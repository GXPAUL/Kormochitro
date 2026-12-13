package com.kormochitro.controller;

import com.kormochitro.service.SupabaseService;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api")
public class WorkspaceActionController {

    private final SupabaseService supabaseService;

    public WorkspaceActionController(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    @PatchMapping("/teams/{teamId}/members/{userId}/skills")
    public Map<String, String> updateSkills(
            @PathVariable UUID teamId,
            @PathVariable UUID userId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> body) {
        String token = supabaseService.checkUser(authorization);

        Map<String, Object> values = new HashMap<>();
        values.put("skills", body.get("skills"));

        supabaseService.updateRows(token, "team_members",
                "team_id=eq." + teamId + "&user_id=eq." + userId, values);

        Map<String, String> response = new HashMap<>();
        response.put("status", "updated");
        return response;
    }

    @PatchMapping("/notifications/{notificationId}/read")
    public Map<String, String> markNotificationRead(
            @PathVariable UUID notificationId,
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        String token = supabaseService.checkUser(authorization);

        Map<String, Object> values = new HashMap<>();
        values.put("read_at", java.time.Instant.now().toString());

        supabaseService.updateRows(token, "notifications", "id=eq." + notificationId, values);

        Map<String, String> response = new HashMap<>();
        response.put("status", "updated");
        return response;
    }

    @PatchMapping("/notifications/read-all")
    public Map<String, String> markAllNotificationsRead(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        String token = supabaseService.checkUser(authorization);
        String userId = supabaseService.getAuthenticatedUserId(token);

        Map<String, Object> values = new HashMap<>();
        values.put("read_at", java.time.Instant.now().toString());

        supabaseService.updateRows(token, "notifications",
                "recipient_id=eq." + userId + "&read_at=is.null", values);

        Map<String, String> response = new HashMap<>();
        response.put("status", "updated");
        return response;
    }
}
