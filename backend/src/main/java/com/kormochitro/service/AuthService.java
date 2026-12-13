package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class AuthService {

    @Value("${supabase.url:}")
    private String supabaseUrl;

    @Value("${supabase.publishable-key:}")
    private String publishableKey;

    @Value("${supabase.secret-key:}")
    private String secretKey;

    private final RestTemplate restTemplate = new RestTemplate();
    private final Map<String, RateLimitEntry> attempts = new HashMap<>();

    public Map<String, Object> login(String loginId, String password, String ipAddress) {
        String identifier = loginId == null ? "" : loginId.trim();
        String cleanPassword = password == null ? "" : password;

        if (identifier.isEmpty() || cleanPassword.isEmpty()
                || identifier.length() > 254 || cleanPassword.length() > 256) {
            throw new ApiException(400, "Enter your student ID or email and password.");
        }

        String normalizedLogin = identifier.toLowerCase();
        String ip = ipAddress == null || ipAddress.isEmpty() ? "unknown" : ipAddress;

        if (rateLimited("ip:" + ip, 30) || rateLimited("login:" + normalizedLogin, 8)) {
            throw new ApiException(429, "Too many attempts. Try again in a minute.");
        }

        checkSettings();

        String email = normalizedLogin;

        if (!normalizedLogin.contains("@")) {
            email = findStudentEmail(normalizedLogin);
        }

        Map<String, Object> body = new HashMap<>();
        body.put("email", email);
        body.put("password", cleanPassword);

        try {
            HttpEntity<Map<String, Object>> request = new HttpEntity<>(body, createPublishableHeaders());

            Map<String, Object> session = restTemplate.exchange(
                    supabaseUrl + "/auth/v1/token?grant_type=password",
                    HttpMethod.POST,
                    request,
                    new ParameterizedTypeReference<Map<String, Object>>() {}
            ).getBody();

            if (session == null || session.get("access_token") == null
                    || session.get("refresh_token") == null) {
                throw new ApiException(401, "Invalid student ID/email or password.");
            }

            return session;
        } catch (HttpStatusCodeException error) {
            int status = error.getStatusCode().value();

            if (status == 429) {
                throw new ApiException(429, "Too many attempts. Try again in a minute.");
            }

            if (status == 400 || status == 401) {
                throw new ApiException(401, "Invalid student ID/email or password.");
            }

            throw new ApiException(503, "Login is temporarily unavailable. Try again.");
        }
    }

    public Map<String, Object> register(String loginId, String name, String email, String password) {
        String studentId = loginId == null ? "" : loginId.trim().toLowerCase();
        String fullName = name == null ? "" : name.trim();
        String studentEmail = email == null ? "" : email.trim().toLowerCase();
        String studentPassword = password == null ? "" : password;

        if (!studentId.matches("[a-z0-9._-]{3,40}")) {
            throw new ApiException(400, "Student ID must use 3–40 letters, numbers, dots, underscores or hyphens.");
        }

        if (fullName.length() < 2 || fullName.length() > 100) {
            throw new ApiException(400, "Enter a name between 2 and 100 characters.");
        }

        if (!studentEmail.contains("@") || studentEmail.length() > 254) {
            throw new ApiException(400, "Enter a valid email address.");
        }

        if (studentPassword.isEmpty() || studentPassword.length() > 256) {
            throw new ApiException(400, "Enter a valid password.");
        }

        checkSettings();

        Map<String, Object> userData = new HashMap<>();
        userData.put("login_id", studentId);
        userData.put("full_name", fullName);

        Map<String, Object> body = new HashMap<>();
        body.put("email", studentEmail);
        body.put("password", studentPassword);
        body.put("data", userData);

        try {
            HttpEntity<Map<String, Object>> request = new HttpEntity<>(body, createPublishableHeaders());

            Map<String, Object> result = restTemplate.exchange(
                    supabaseUrl + "/auth/v1/signup",
                    HttpMethod.POST,
                    request,
                    new ParameterizedTypeReference<Map<String, Object>>() {}
            ).getBody();

            if (result == null || result.get("user") == null) {
                throw new ApiException(502, "The account could not be created.");
            }

            return result;
        } catch (HttpStatusCodeException error) {
            int status = error.getStatusCode().value();

            if (status == 429) {
                throw new ApiException(429, "Too many registration attempts. Try again later.");
            }

            throw new ApiException(400, "The account could not be created. Check the details and try again.");
        }
    }

    private String findStudentEmail(String studentId) {
        if (secretKey == null || secretKey.isBlank()) {
            throw new ApiException(503, "Student ID login is not configured on the Java server.");
        }

        String safeId = UriUtils.encodeQueryParam(studentId, StandardCharsets.UTF_8);
        String query = "select=email&login_id=eq." + safeId + "&limit=1";

        HttpHeaders headers = new HttpHeaders();
        headers.set("apikey", secretKey);
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));

        try {
            HttpEntity<Void> request = new HttpEntity<>(headers);

            List<Map<String, Object>> rows = restTemplate.exchange(
                    supabaseUrl + "/rest/v1/profiles?" + query,
                    HttpMethod.GET,
                    request,
                    new ParameterizedTypeReference<List<Map<String, Object>>>() {}
            ).getBody();

            if (rows == null || rows.isEmpty() || rows.get(0).get("email") == null) {
                throw new ApiException(401, "Invalid student ID/email or password.");
            }

            return String.valueOf(rows.get(0).get("email"));
        } catch (HttpStatusCodeException error) {
            throw new ApiException(503, "Student ID lookup is temporarily unavailable.");
        }
    }

    private boolean rateLimited(String key, int limit) {
        synchronized (attempts) {
            long now = System.currentTimeMillis();

            if (attempts.size() >= 1000) {
                List<String> expiredKeys = new ArrayList<>();

                for (Map.Entry<String, RateLimitEntry> item : attempts.entrySet()) {
                    if (item.getValue().resetAt <= now) {
                        expiredKeys.add(item.getKey());
                    }
                }

                for (String expiredKey : expiredKeys) {
                    attempts.remove(expiredKey);
                }
            }

            RateLimitEntry current = attempts.get(key);

            if (current == null || current.resetAt <= now) {
                attempts.put(key, new RateLimitEntry(1, now + 60000));
                return false;
            }

            current.count++;
            return current.count > limit;
        }
    }

    private HttpHeaders createPublishableHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("apikey", publishableKey);
        return headers;
    }

    private void checkSettings() {
        if (supabaseUrl == null || supabaseUrl.isBlank()
                || publishableKey == null || publishableKey.isBlank()) {
            throw new ApiException(503, "The Java authentication service is not configured.");
        }

        while (supabaseUrl.endsWith("/")) {
            supabaseUrl = supabaseUrl.substring(0, supabaseUrl.length() - 1);
        }
    }

    private static class RateLimitEntry {
        private int count;
        private long resetAt;

        private RateLimitEntry(int count, long resetAt) {
            this.count = count;
            this.resetAt = resetAt;
        }
    }
}
