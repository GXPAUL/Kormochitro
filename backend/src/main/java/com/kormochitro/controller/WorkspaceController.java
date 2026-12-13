package com.kormochitro.controller;

import com.kormochitro.service.SupabaseService;
import com.kormochitro.service.WorkspaceService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api")
public class WorkspaceController {

    private final SupabaseService supabaseService;
    private final WorkspaceService workspaceService;

    public WorkspaceController(SupabaseService supabaseService, WorkspaceService workspaceService) {
        this.supabaseService = supabaseService;
        this.workspaceService = workspaceService;
    }

    @GetMapping("/workspace")
    public Map<String, Object> getWorkspace(
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        String token = supabaseService.checkUser(authorization);
        String userId = supabaseService.getAuthenticatedUserId(token);

        return workspaceService.loadWorkspace(userId, token);
    }
}
