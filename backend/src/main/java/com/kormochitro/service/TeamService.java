package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class TeamService {

    private final SupabaseService supabaseService;

    public TeamService(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    public Map<String, Object> lookupAssignment(String token, Map<String, Object> input) {
        String joinCode = text(input.get("joinCode")).trim();

        if (joinCode.isEmpty()) {
            throw new ApiException(400, "Enter an assignment join code.");
        }

        Map<String, Object> lookupParameters = new HashMap<>();
        lookupParameters.put("p_join_code", joinCode.toUpperCase());

        Object assignmentResult = supabaseService.callRpc(
                token, "lookup_assignment_by_code", lookupParameters);

        if (!(assignmentResult instanceof List<?>)
                || ((List<?>) assignmentResult).isEmpty()) {
            throw new ApiException(404, "No assignment found for that join code.");
        }

        Object firstRow = ((List<?>) assignmentResult).get(0);

        if (!(firstRow instanceof Map<?, ?>)) {
            throw new ApiException(502, "The assignment lookup returned invalid data.");
        }

        Map<?, ?> assignment = (Map<?, ?>) firstRow;
        UUID assignmentId;

        try {
            assignmentId = UUID.fromString(text(assignment.get("id")));
        } catch (IllegalArgumentException error) {
            throw new ApiException(502, "The assignment lookup returned an invalid ID.");
        }

        Map<String, Object> teamParameters = new HashMap<>();
        teamParameters.put("p_assignment_id", assignmentId.toString());

        Object teamsResult = supabaseService.callRpc(
                token, "list_joinable_teams", teamParameters);

        if (teamsResult != null && !(teamsResult instanceof List<?>)) {
            throw new ApiException(502, "The team lookup returned invalid data.");
        }

        Map<String, Object> result = new HashMap<>();
        result.put("assignment", assignment);
        result.put("teams", teamsResult == null ? List.of() : teamsResult);
        return result;
    }

    public Object createTeam(String token, UUID assignmentId, Map<String, Object> input) {
        String name = text(input.get("name")).trim();
        String topic = text(input.get("topic")).trim();

        if (name.length() < 2 || name.length() > 80) {
            throw new ApiException(400, "Team name must be between 2 and 80 characters.");
        }

        if (topic.length() < 2 || topic.length() > 240) {
            throw new ApiException(400, "Project topic must be between 2 and 240 characters.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_assignment_id", assignmentId.toString());
        parameters.put("p_name", name);
        parameters.put("p_topic", topic);

        return supabaseService.callRpc(token, "create_team_and_join", parameters);
    }

    public Object joinTeam(String token, UUID teamId) {
        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());

        return supabaseService.callRpc(token, "join_team_by_id", parameters);
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
