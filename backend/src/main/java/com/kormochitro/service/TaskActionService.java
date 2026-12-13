package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class TaskActionService {

    private final SupabaseService supabaseService;

    public TaskActionService(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    public Object createFlexibleTask(String token, UUID teamId, Map<String, Object> input) {
        String title = text(input.get("title")).trim();
        String description = text(input.get("description")).trim();
        String expectedResult = text(input.get("expectedResult")).trim();
        String taskType = text(input.get("taskType")).trim().toUpperCase(Locale.ROOT);
        String deadline = text(input.get("deadline")).trim();
        String assigneeId = text(input.get("assigneeId")).trim();

        if (title.length() < 2 || title.length() > 160) {
            throw new ApiException(400, "Task title must be between 2 and 160 characters.");
        }

        if (description.length() > 2000 || expectedResult.length() > 2000) {
            throw new ApiException(400, "Instructions and expected result must be 2,000 characters or fewer.");
        }

        if (taskType.isEmpty()) {
            taskType = "OTHER";
        }

        if (!isTaskType(taskType)) {
            throw new ApiException(400, "Choose a valid task category.");
        }

        try {
            LocalDate.parse(deadline);
        } catch (DateTimeParseException error) {
            throw new ApiException(400, "Choose a valid task deadline.");
        }

        String cleanAssignee = null;

        if (!assigneeId.isEmpty()) {
            try {
                cleanAssignee = UUID.fromString(assigneeId).toString();
            } catch (IllegalArgumentException error) {
                throw new ApiException(400, "Choose a valid team member.");
            }
        }

        Map<String, Object> task = new HashMap<>();
        task.put("title", title);
        task.put("description", description);
        task.put("expected_result", expectedResult);
        task.put("task_type", taskType);
        task.put("deadline", deadline);
        task.put("assignee_id", cleanAssignee);

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());
        parameters.put("p_task", task);

        return supabaseService.callRpc(token, "create_flexible_team_task", parameters);
    }

    public Object requestHandover(String token, UUID taskId, Map<String, Object> input) {
        String reason = text(input.get("reason")).trim();

        if (reason.length() < 2 || reason.length() > 500) {
            throw new ApiException(400, "Explain why you need this task handed over (2–500 characters).");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_reason", reason);

        return supabaseService.callRpc(token, "request_task_handover", parameters);
    }

    public Object resolveHandover(String token, UUID requestId, Map<String, Object> input) {
        String assigneeText = text(input.get("newAssigneeId")).trim();
        String note = text(input.get("resolutionNote")).trim();

        UUID newAssigneeId;

        try {
            newAssigneeId = UUID.fromString(assigneeText);
        } catch (IllegalArgumentException error) {
            throw new ApiException(400, "Choose another current team member.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_request_id", requestId.toString());
        parameters.put("p_new_assignee_id", newAssigneeId.toString());
        parameters.put("p_resolution_note", note);

        return supabaseService.callRpc(token, "resolve_task_handover", parameters);
    }

    public Object logProgress(String token, UUID taskId, Map<String, Object> input) {
        Object hoursValue = input.get("hours");
        String note = text(input.get("note")).trim();

        if (!(hoursValue instanceof Number)) {
            throw new ApiException(400, "Enter valid hours and a progress note.");
        }

        Number hours = (Number) hoursValue;
        double amount = hours.doubleValue();

        if (Double.isNaN(amount) || Double.isInfinite(amount)
                || amount <= 0 || amount > 1000 || note.isEmpty() || note.length() > 2000) {
            throw new ApiException(400, "Enter valid hours and a progress note.");
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_task_id", taskId.toString());
        parameters.put("p_hours", hours);
        parameters.put("p_note", note);

        return supabaseService.callRpc(token, "log_task_progress", parameters);
    }

    private boolean isTaskType(String value) {
        return value.equals("CODE")
                || value.equals("DESIGN")
                || value.equals("DOCUMENT")
                || value.equals("CALCULATION")
                || value.equals("PRESENTATION")
                || value.equals("OTHER");
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }
}
