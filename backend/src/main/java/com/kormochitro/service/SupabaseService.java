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

import java.util.Map;
import java.util.List;

@Service
public class SupabaseService {

    @Value("${supabase.url:}")
    private String supabaseUrl;

    @Value("${supabase.publishable-key:}")
    private String publishableKey;

    private final RestTemplate restTemplate = new RestTemplate();

    public String checkUser(String authorizationHeader) {
        String token = readToken(authorizationHeader);
        checkSettings();

        try {
            HttpEntity<Void> request = new HttpEntity<>(createHeaders(token));

            restTemplate.exchange(
                    supabaseUrl + "/auth/v1/user",
                    HttpMethod.GET,
                    request,
                    new ParameterizedTypeReference<Map<String, Object>>() {}
            );

            return token;
        } catch (HttpStatusCodeException error) {
            throw new ApiException(401, "Your session is invalid or expired. Please sign in again.");
        } catch (Exception error) {
            throw new ApiException(502, "Could not contact the authentication service.");
        }
    }

    public Map<String, Object> insertAssignment(String token, Map<String, Object> assignment) {
        checkSettings();

        HttpHeaders headers = createHeaders(token);
        headers.set("Prefer", "return=representation");

        try {
            HttpEntity<Map<String, Object>> request = new HttpEntity<>(assignment, headers);

            List<Map<String, Object>> rows = restTemplate.exchange(
                    supabaseUrl + "/rest/v1/assignments?select=*",
                    HttpMethod.POST,
                    request,
                    new ParameterizedTypeReference<List<Map<String, Object>>>() {}
            ).getBody();

            if (rows == null || rows.isEmpty()) {
                throw new ApiException(502, "The assignment was not returned after saving.");
            }

            return rows.get(0);
        } catch (HttpStatusCodeException error) {
            int status = error.getStatusCode().value();

            if (status == 401 || status == 403) {
                throw new ApiException(status, "You are not allowed to create this assignment.");
            }

            if (status == 400) {
                throw new ApiException(400, "The assignment details were rejected. Check the title, dates and team size.");
            }

            throw new ApiException(502, "The assignment could not be saved.");
        }
    }

    public Object callRpc(String token, String functionName, Map<String, Object> parameters) {
        checkSettings();

        try {
            HttpEntity<Map<String, Object>> request = new HttpEntity<>(parameters, createHeaders(token));

            return restTemplate.exchange(
                    supabaseUrl + "/rest/v1/rpc/" + functionName,
                    HttpMethod.POST,
                    request,
                    Object.class
            ).getBody();
        } catch (HttpStatusCodeException error) {
            int status = error.getStatusCode().value();

            if (status == 401 || status == 403) {
                throw new ApiException(status, "You are not allowed to perform this action.");
            }

            if (status == 400) {
                throw new ApiException(400, "The request was rejected. Check the team and its current state.");
            }

            throw new ApiException(502, "The database request failed.");
        } catch (ApiException error) {
            throw error;
        } catch (Exception error) {
            throw new ApiException(502, "Could not contact the database service.");
        }
    }

    private String readToken(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            throw new ApiException(401, "Sign in is required.");
        }

        String token = authorizationHeader.substring(7).trim();

        if (token.isEmpty()) {
            throw new ApiException(401, "Sign in is required.");
        }

        return token;
    }

    private HttpHeaders createHeaders(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("apikey", publishableKey);
        headers.setBearerAuth(token);
        return headers;
    }

    private void checkSettings() {
        if (supabaseUrl == null || supabaseUrl.isBlank()
                || publishableKey == null || publishableKey.isBlank()) {
            throw new ApiException(503, "The backend Supabase settings are missing.");
        }

        supabaseUrl = supabaseUrl.replaceAll("/+$", "");
    }
}
