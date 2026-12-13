package com.kormochitro.controller;

import com.kormochitro.dto.DistributionPreviewRequest;
import com.kormochitro.model.DistributionPlan;
import com.kormochitro.model.ParentTask;
import com.kormochitro.service.SupabaseService;
import com.kormochitro.service.TaskDistributionService;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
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

        List<Map<String, Object>> members = supabaseService.selectRows(
                token,
                "team_members",
                "select=user_id&team_id=eq." + teamId + "&order=user_id.asc"
        );

        List<String> memberIds = new ArrayList<>();

        if (members != null) {
            for (Map<String, Object> member : members) {
                memberIds.add(String.valueOf(member.get("user_id")));
            }
        }

        /* Keep the member list empty when the team has no visible members.
           The Java planner will reject an unsupported team size. */
        /*
        for (Map<String, Object> member : members) {
            memberIds.add(String.valueOf(member.get("user_id")));
        }
        */

        DistributionPlan plan = taskDistributionService.createPreview(memberIds);
        List<Map<String, Object>> parentAssignments = new ArrayList<>();

        for (ParentTask parent : plan.getParentTasks()) {
            Map<String, Object> assignment = new HashMap<>();
            assignment.put("parent_code", parent.getCode());
            assignment.put("assignee_id", parent.getAssigneeId());
            parentAssignments.add(assignment);
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());
        parameters.put("p_parent_assignments", parentAssignments);

        return supabaseService.callRpc(token, "save_team_task_distribution_java", parameters);
    }
}
