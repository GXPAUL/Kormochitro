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
import org.springframework.http.client.JdkClientHttpRequestFactory;

import java.util.Map;
import java.util.List;
import java.util.HashMap;
import java.nio.charset.StandardCharsets;
import org.springframework.web.util.UriUtils;

@Service
public class SupabaseService {

    @Value("${supabase.url:}")
    private String supabaseUrl;

    @Value("${supabase.publishable-key:}")
    private String publishableKey;

    private final RestTemplate restTemplate = new RestTemplate(new JdkClientHttpRequestFactory());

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

    public List<Map<String, Object>> selectRows(String token, String table, String query) {
        checkTable(table);
        checkSettings();

        try {
            HttpEntity<Void> request = new HttpEntity<>(createHeaders(token));

            return restTemplate.exchange(
                    supabaseUrl + "/rest/v1/" + table + "?" + query,
                    HttpMethod.GET,
                    request,
                    new ParameterizedTypeReference<List<Map<String, Object>>>() {}
            ).getBody();
        } catch (HttpStatusCodeException error) {
            throw new ApiException(error.getStatusCode().value(), "Could not load " + table + " data.");
        } catch (Exception error) {
            throw new ApiException(502, "Could not contact the database service.");
        }
    }

    public void updateRows(String token, String table, String query, Map<String, Object> values) {
        checkTable(table);
        checkSettings();

        try {
            HttpEntity<Map<String, Object>> request = new HttpEntity<>(values, createHeaders(token));

            restTemplate.exchange(
                    supabaseUrl + "/rest/v1/" + table + "?" + query,
                    HttpMethod.PATCH,
                    request,
                    Object.class
            );
        } catch (HttpStatusCodeException error) {
            throw new ApiException(error.getStatusCode().value(), "The " + table + " update was rejected.");
        } catch (Exception error) {
            throw new ApiException(502, "Could not contact the database service.");
        }
    }

    public void uploadStorageFile(String token, String storagePath, byte[] file, String mimeType) {
        checkSettings();

        try {
            String safePath = UriUtils.encodePath(storagePath, StandardCharsets.UTF_8);
            HttpHeaders headers = createHeaders(token);
            headers.setContentType(MediaType.parseMediaType(mimeType));
            headers.set("x-upsert", "false");

            HttpEntity<byte[]> request = new HttpEntity<>(file, headers);

            restTemplate.exchange(
                    supabaseUrl + "/storage/v1/object/task-submissions/" + safePath,
                    HttpMethod.POST,
                    request,
                    Object.class
            );
        } catch (HttpStatusCodeException error) {
            int status = error.getStatusCode().value();

            if (status == 401 || status == 403) {
                throw new ApiException(status, "You are not allowed to upload this file.");
            }

            throw new ApiException(400, "The file could not be uploaded to private storage.");
        } catch (ApiException error) {
            throw error;
        } catch (Exception error) {
            throw new ApiException(502, "Could not contact file storage.");
        }
    }

    public void removeStorageFile(String token, String storagePath) {
        checkSettings();

        try {
            List<String> paths = new java.util.ArrayList<>();
            paths.add(storagePath);

            Map<String, Object> body = new HashMap<>();
            body.put("prefixes", paths);

            HttpEntity<Map<String, Object>> request = new HttpEntity<>(body, createHeaders(token));

            restTemplate.exchange(
                    supabaseUrl + "/storage/v1/object/task-submissions",
                    HttpMethod.DELETE,
                    request,
                    Object.class
            );
        } catch (HttpStatusCodeException error) {
            throw new ApiException(error.getStatusCode().value(), "The stored file could not be removed.");
        } catch (ApiException error) {
            throw error;
        } catch (Exception error) {
            throw new ApiException(502, "Could not contact file storage.");
        }
    }

    public String createSignedUrl(String token, String storagePath) {
        checkSettings();

        try {
            String safePath = UriUtils.encodePath(storagePath, StandardCharsets.UTF_8);
            Map<String, Object> body = new HashMap<>();
            body.put("expiresIn", 3600);

            HttpEntity<Map<String, Object>> request = new HttpEntity<>(body, createHeaders(token));

            Map<String, Object> result = restTemplate.exchange(
                    supabaseUrl + "/storage/v1/object/sign/task-submissions/" + safePath,
                    HttpMethod.POST,
                    request,
                    new ParameterizedTypeReference<Map<String, Object>>() {}
            ).getBody();

            if (result == null || result.get("signedURL") == null) {
                return null;
            }

            String signedUrl = String.valueOf(result.get("signedURL"));

            if (signedUrl.startsWith("http://") || signedUrl.startsWith("https://")) {
                return signedUrl;
            }

            return supabaseUrl + "/storage/v1" + signedUrl;
        } catch (Exception error) {
            return null;
        }
    }

    public String getAuthenticatedUserId(String token) {
        try {
            HttpEntity<Void> request = new HttpEntity<>(createHeaders(token));

            Map<String, Object> user = restTemplate.exchange(
                    supabaseUrl + "/auth/v1/user",
                    HttpMethod.GET,
                    request,
                    new ParameterizedTypeReference<Map<String, Object>>() {}
            ).getBody();

            if (user == null || user.get("id") == null) {
                throw new ApiException(401, "Your session is invalid. Please sign in again.");
            }

            return String.valueOf(user.get("id"));
        } catch (HttpStatusCodeException error) {
            throw new ApiException(401, "Your session is invalid. Please sign in again.");
        } catch (ApiException error) {
            throw error;
        } catch (Exception error) {
            throw new ApiException(502, "Could not contact the authentication service.");
        }
    }

    private void checkTable(String table) {
        String[] allowedTables = {
                "profiles", "assignments", "teams", "team_members", "tasks",
                "progress_updates", "task_submissions", "reviews", "audit_log",
                "notifications", "task_handover_requests",
                "task_distribution_allocations", "task_distribution_parent_tasks",
                "student_portfolio_demo_projects"
        };

        for (String allowed : allowedTables) {
            if (allowed.equals(table)) {
                return;
            }
        }

        throw new ApiException(404, "This database table is not available.");
    }

    public Object callRpc(String token, String functionName, Map<String, Object> parameters) {
        checkFunction(functionName);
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

    private void checkFunction(String functionName) {
        String[] allowedFunctions = {
                "create_flexible_team_task",
                "request_task_handover",
                "resolve_task_handover",
                "log_task_progress",
                "release_pending_task",
                "reassign_team_task",
                "add_team_task",
                "add_team_task_parts",
                "submit_task_with_evidence",
                "cast_task_review_vote",
                "teacher_override_task",
                "create_task_plan",
                "rebalance_pending_plan",
                "lookup_assignment_by_code",
                "list_joinable_teams",
                "create_team_and_join",
                "join_team_by_id",
                "import_assignment_roster",
                "save_team_task_distribution_java",

        };

        for (String allowed : allowedFunctions) {
            if (allowed.equals(functionName)) {
                return;
            }
        }

        throw new ApiException(404, "This database action is not available.");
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
