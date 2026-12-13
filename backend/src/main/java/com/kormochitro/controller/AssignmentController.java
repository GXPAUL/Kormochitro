package com.kormochitro.controller;

import com.kormochitro.service.AssignmentService;
import com.kormochitro.service.SupabaseService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/assignments")
public class AssignmentController {

    private final SupabaseService supabaseService;
    private final AssignmentService assignmentService;

    public AssignmentController(SupabaseService supabaseService,
                                AssignmentService assignmentService) {
        this.supabaseService = supabaseService;
        this.assignmentService = assignmentService;
    }

    @PostMapping
    public Map<String, Object> createAssignment(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> input) {

        String token = supabaseService.checkUser(authorization);
        String teacherId = supabaseService.getAuthenticatedUserId(token);

        return assignmentService.createAssignment(token, teacherId, input);
    }
}
