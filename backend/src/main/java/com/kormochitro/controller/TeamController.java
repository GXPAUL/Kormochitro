package com.kormochitro.controller;

import com.kormochitro.service.SupabaseService;
import com.kormochitro.service.TeamService;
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
public class TeamController {

    private final SupabaseService supabaseService;
    private final TeamService teamService;

    public TeamController(SupabaseService supabaseService, TeamService teamService) {
        this.supabaseService = supabaseService;
        this.teamService = teamService;
    }

    @PostMapping("/assignments/lookup")
    public Map<String, Object> lookupAssignment(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {
        String token = supabaseService.checkUser(authorization);
        return teamService.lookupAssignment(token, input);
    }

    @PostMapping("/assignments/{assignmentId}/teams")
    public Object createTeam(
            @PathVariable UUID assignmentId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {
        String token = supabaseService.checkUser(authorization);
        return teamService.createTeam(token, assignmentId, input);
    }

    @PostMapping("/teams/{teamId}/join")
    public Object joinTeam(
            @PathVariable UUID teamId,
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        String token = supabaseService.checkUser(authorization);
        return teamService.joinTeam(token, teamId);
    }
}
