package com.kormochitro.controller;

import com.kormochitro.dto.DistributionPreviewRequest;
import com.kormochitro.service.SupabaseService;
import com.kormochitro.service.TaskDistributionService;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class TaskDistributionController {

    private final TaskDistributionService taskDistributionService;
    private final SupabaseService supabaseService;

    public TaskDistributionController(TaskDistributionService taskDistributionService,
                                      SupabaseService supabaseService) {
        this.taskDistributionService = taskDistributionService;
        this.supabaseService = supabaseService;
    }

    @PostMapping("/task-distribution/preview")
    public Object preview(@RequestBody DistributionPreviewRequest request) {
        return taskDistributionService.createPreview(request.getMemberIds());
    }

    @PostMapping("/teams/{teamId}/task-distribution")
    public Object generate(@PathVariable UUID teamId,
                           @RequestHeader(value = "Authorization", required = false) String authorization) {
        String token = supabaseService.checkUser(authorization);

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());

        return supabaseService.callRpc(token, "generate_team_task_distribution", parameters);
    }
}
