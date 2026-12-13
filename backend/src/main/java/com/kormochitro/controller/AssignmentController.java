package com.kormochitro.controller;

import com.kormochitro.exception.ApiException;
import com.kormochitro.service.SupabaseService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.SecureRandom;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/assignments")
public class AssignmentController {

    private final SupabaseService supabaseService;
    private final SecureRandom random = new SecureRandom();
    private final String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public AssignmentController(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    @PostMapping
    public Map<String, Object> createAssignment(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {

        String token = supabaseService.checkUser(authorization);
        String teacherId = supabaseService.getAuthenticatedUserId(token);

        String title = String.valueOf(input.getOrDefault("title", "")).trim();
        String startDate = String.valueOf(input.getOrDefault("start_date", ""));
        String deadline = String.valueOf(input.getOrDefault("deadline", ""));
        String assignmentType = String.valueOf(input.getOrDefault("assignment_type", ""));
        int maxTeamSize;

        try {
            maxTeamSize = Integer.parseInt(String.valueOf(input.get("max_team_size")));
        } catch (Exception error) {
            throw new ApiException(400, "Team size must be 3, 4 or 5 students.");
        }

        if (title.isEmpty()) {
            throw new ApiException(400, "Assignment title is required.");
        }

        if (startDate.isEmpty() || deadline.isEmpty() || deadline.compareTo(startDate) < 0) {
            throw new ApiException(400, "Choose a valid start date and deadline.");
        }

        if (maxTeamSize < 3 || maxTeamSize > 5) {
            throw new ApiException(400, "Team size must be 3, 4 or 5 students.");
        }

        if (!assignmentType.equals("PRESENTATION") && !assignmentType.equals("LAB_PROJECT")) {
            throw new ApiException(400, "Choose Presentation or Lab project.");
        }

        Map<String, Object> assignment = new HashMap<>();
        assignment.put("teacher_id", teacherId);
        assignment.put("title", title);
        assignment.put("course_name", String.valueOf(input.getOrDefault("course_name", "")).trim());
        assignment.put("description", String.valueOf(input.getOrDefault("description", "")).trim());
        assignment.put("template_key", "GENERAL");
        assignment.put("assignment_type", assignmentType);
        assignment.put("start_date", startDate);
        assignment.put("deadline", deadline);
        assignment.put("max_team_size", maxTeamSize);
        assignment.put("join_code", createJoinCode());

        return supabaseService.insertAssignment(token, assignment);
    }

    private String createJoinCode() {
        String code = "KRM-";

        for (int i = 0; i < 4; i++) {
            int index = random.nextInt(alphabet.length());
            code += alphabet.charAt(index);
        }

        return code;
    }
}
