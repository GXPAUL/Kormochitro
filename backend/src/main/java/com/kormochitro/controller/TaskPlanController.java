package com.kormochitro.controller;

import com.kormochitro.service.SupabaseService;
import com.kormochitro.service.TaskPlanService;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/teams/{teamId}/tasks/plan")
public class TaskPlanController {

    private final SupabaseService supabaseService;
    private final TaskPlanService taskPlanService;

    public TaskPlanController(SupabaseService supabaseService, TaskPlanService taskPlanService) {
        this.supabaseService = supabaseService;
        this.taskPlanService = taskPlanService;
    }

    @PostMapping
    public Object createPlan(
            @PathVariable UUID teamId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {
        String token = supabaseService.checkUser(authorization);
        return taskPlanService.createPlan(token, teamId, input);
    }

    @PatchMapping
    public Object rebalancePlan(
            @PathVariable UUID teamId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {
        String token = supabaseService.checkUser(authorization);
        return taskPlanService.rebalancePlan(token, teamId, input);
    }
}
