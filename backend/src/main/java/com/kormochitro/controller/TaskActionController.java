package com.kormochitro.controller;

import com.kormochitro.service.SupabaseService;
import com.kormochitro.service.TaskActionService;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class TaskActionController {

    private final SupabaseService supabaseService;
    private final TaskActionService taskActionService;

    public TaskActionController(SupabaseService supabaseService, TaskActionService taskActionService) {
        this.supabaseService = supabaseService;
        this.taskActionService = taskActionService;
    }

    @PostMapping("/teams/{teamId}/tasks/flexible")
    public Object createFlexibleTask(
            @PathVariable UUID teamId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {
        String token = supabaseService.checkUser(authorization);
        return taskActionService.createFlexibleTask(token, teamId, input);
    }

    @PostMapping("/tasks/{taskId}/handover")
    public Object requestHandover(
            @PathVariable UUID taskId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {
        String token = supabaseService.checkUser(authorization);
        return taskActionService.requestHandover(token, taskId, input);
    }

    @PostMapping("/handovers/{requestId}/resolve")
    public Object resolveHandover(
            @PathVariable UUID requestId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {
        String token = supabaseService.checkUser(authorization);
        return taskActionService.resolveHandover(token, requestId, input);
    }

    @PostMapping("/tasks/{taskId}/progress")
    public Object logProgress(
            @PathVariable UUID taskId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {
        String token = supabaseService.checkUser(authorization);
        return taskActionService.logProgress(token, taskId, input);
    }
}
