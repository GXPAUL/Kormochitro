package com.kormochitro.controller;

import com.kormochitro.exception.ApiException;
import com.kormochitro.service.SupabaseService;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/rpc")
public class DatabaseController {

    private final SupabaseService supabaseService;
    private final Map<String, String> allowedFunctions = new HashMap<>();

    public DatabaseController(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;

        allowedFunctions.put("lookup_assignment_by_code", "lookup_assignment_by_code");
        allowedFunctions.put("list_joinable_teams", "list_joinable_teams");
        allowedFunctions.put("create_team_and_join", "create_team_and_join");
        allowedFunctions.put("join_team_by_id", "join_team_by_id");
        allowedFunctions.put("create_task_plan", "create_task_plan");
        allowedFunctions.put("rebalance_pending_plan", "rebalance_pending_plan");
        allowedFunctions.put("release_pending_task", "release_pending_task");
        allowedFunctions.put("add_team_task", "add_team_task");
        allowedFunctions.put("add_team_task_parts", "add_team_task_parts");
        allowedFunctions.put("reassign_team_task", "reassign_team_task");
        allowedFunctions.put("create_flexible_team_task", "create_flexible_team_task");
        allowedFunctions.put("request_task_handover", "request_task_handover");
        allowedFunctions.put("resolve_task_handover", "resolve_task_handover");
        allowedFunctions.put("log_task_progress", "log_task_progress");
        allowedFunctions.put("submit_task_with_evidence", "submit_task_with_evidence");
        allowedFunctions.put("cast_task_review_vote", "cast_task_review_vote");
        allowedFunctions.put("teacher_override_task", "teacher_override_task");
        allowedFunctions.put("import_assignment_roster", "import_assignment_roster");
        allowedFunctions.put("generate_team_task_distribution", "generate_team_task_distribution");
    }

    @PostMapping("/{functionName}")
    public Object runFunction(@PathVariable String functionName,
                              @RequestHeader(value = "Authorization", required = false) String authorization,
                              @RequestBody Map<String, Object> parameters) {
        String databaseFunction = allowedFunctions.get(functionName);

        if (databaseFunction == null) {
            throw new ApiException(404, "This database operation is not available.");
        }

        String token = supabaseService.checkUser(authorization);
        return supabaseService.callRpc(token, databaseFunction, parameters);
    }
}
