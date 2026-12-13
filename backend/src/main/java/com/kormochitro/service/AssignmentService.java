package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Map;

@Service
public class AssignmentService {

    private final SupabaseService supabaseService;
    private final SecureRandom random = new SecureRandom();
    private final String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    public AssignmentService(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    public Map<String, Object> createAssignment(String token, String teacherId,
                                                 Map<String, Object> input) {
        String title = text(input.get("title")).trim();
        String startDate = text(input.get("start_date")).trim();
        String deadline = text(input.get("deadline")).trim();
        String assignmentType = text(input.get("assignment_type")).trim();
        int maxTeamSize = readTeamSize(input.get("max_team_size"));

        if (title.isEmpty()) {
            throw new ApiException(400, "Assignment title is required.");
        }

        try {
            LocalDate start = LocalDate.parse(startDate);
            LocalDate end = LocalDate.parse(deadline);

            if (end.isBefore(start)) {
                throw new ApiException(400, "Choose a valid start date and deadline.");
            }
        } catch (DateTimeParseException error) {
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
        assignment.put("course_name", text(input.get("course_name")).trim());
        assignment.put("description", text(input.get("description")).trim());
        assignment.put("template_key", "GENERAL");
        assignment.put("assignment_type", assignmentType);
        assignment.put("start_date", startDate);
        assignment.put("deadline", deadline);
        assignment.put("max_team_size", maxTeamSize);
        assignment.put("join_code", createJoinCode());

        return supabaseService.insertAssignment(token, assignment);
    }

    private int readTeamSize(Object value) {
        try {
            return Integer.parseInt(String.valueOf(value));
        } catch (Exception error) {
            throw new ApiException(400, "Team size must be 3, 4 or 5 students.");
        }
    }

    private String createJoinCode() {
        String code = "KRM-";

        for (int i = 0; i < 4; i++) {
            int index = random.nextInt(alphabet.length());
            code += alphabet.charAt(index);
        }

        return code;
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
