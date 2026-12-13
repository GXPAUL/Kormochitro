package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class TaskPlanService {

    private final SupabaseService supabaseService;

    public TaskPlanService(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    public Object createPlan(String token, UUID teamId, Map<String, Object> input) {
        List<?> inputTasks = readTaskList(input.get("tasks"));

        if (inputTasks.isEmpty()) {
            throw new ApiException(400, "The task plan is empty.");
        }

        List<Map<String, Object>> tasks = new ArrayList<>();

        for (int i = 0; i < inputTasks.size(); i++) {
            Map<String, Object> source = readTask(inputTasks.get(i), i);
            Map<String, Object> task = new HashMap<>();

            String title = text(source.get("title")).trim();
            String description = text(source.get("description"));
            String taskType = text(source.get("task_type")).trim().toUpperCase(Locale.ROOT);
            String deadline = text(source.get("deadline")).trim();
            String assignReason = text(source.get("assign_reason"));
            int effortPoints = readEffort(source.get("effort_points"), i);
            String assigneeId = readUuid(source.get("assignee_id"), i, "task owner", false);

            if (title.length() < 2 || title.length() > 160) {
                throw new ApiException(400, "Task " + (i + 1) + ": title must be between 2 and 160 characters.");
            }

            if (!isTaskType(taskType)) {
                throw new ApiException(400, "Task " + (i + 1) + ": choose a valid task category.");
            }

            try {
                LocalDate.parse(deadline);
            } catch (DateTimeParseException error) {
                throw new ApiException(400, "Task " + (i + 1) + ": choose a valid deadline.");
            }

            task.put("title", title);
            task.put("description", description);
            task.put("task_type", taskType);
            task.put("effort_points", effortPoints);
            task.put("deadline", deadline);
            task.put("assignee_id", assigneeId);
            task.put("assign_reason", assignReason);
            tasks.add(task);
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());
        parameters.put("p_tasks", tasks);

        return supabaseService.callRpc(token, "create_task_plan", parameters);
    }

    public Object rebalancePlan(String token, UUID teamId, Map<String, Object> input) {
        List<?> inputTasks = readTaskList(input.get("tasks"));
        List<Map<String, Object>> tasks = new ArrayList<>();
        Set<String> seenTaskIds = new HashSet<>();

        for (int i = 0; i < inputTasks.size(); i++) {
            Map<String, Object> source = readTask(inputTasks.get(i), i);
            String taskId = readUuid(source.get("id"), i, "task", false);
            String assigneeId = readUuid(source.get("assignee_id"), i, "task owner", false);

            if (seenTaskIds.contains(taskId)) {
                throw new ApiException(400, "A task appears more than once in the updated plan.");
            }

            seenTaskIds.add(taskId);

            Map<String, Object> task = new HashMap<>();
            task.put("id", taskId);
            task.put("assignee_id", assigneeId);
            task.put("assign_reason", text(source.get("assign_reason")));
            tasks.add(task);
        }

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_team_id", teamId.toString());
        parameters.put("p_tasks", tasks);

        return supabaseService.callRpc(token, "rebalance_pending_plan", parameters);
    }

    private List<?> readTaskList(Object value) {
        if (!(value instanceof List<?>)) {
            throw new ApiException(400, "The task plan must be a list.");
        }

        return (List<?>) value;
    }

    private Map<String, Object> readTask(Object value, int index) {
        if (!(value instanceof Map<?, ?>)) {
            throw new ApiException(400, "Task " + (index + 1) + " has invalid details.");
        }

        Map<?, ?> source = (Map<?, ?>) value;
        Map<String, Object> task = new HashMap<>();

        for (Map.Entry<?, ?> entry : source.entrySet()) {
            task.put(String.valueOf(entry.getKey()), entry.getValue());
        }

        return task;
    }

    private int readEffort(Object value, int index) {
        if (!(value instanceof Number)) {
            throw new ApiException(400, "Task " + (index + 1) + ": effort points must be a number from 1 to 8.");
        }

        Number number = (Number) value;
        double amount = number.doubleValue();
        int points = number.intValue();

        if (Double.isNaN(amount) || Double.isInfinite(amount)
                || amount != points || points < 1 || points > 8) {
            throw new ApiException(400, "Task " + (index + 1) + ": effort points must be a whole number from 1 to 8.");
        }

        return points;
    }

    private String readUuid(Object value, int index, String field, boolean allowEmpty) {
        String text = text(value).trim();

        if (allowEmpty && text.isEmpty()) {
            return null;
        }

        try {
            return UUID.fromString(text).toString();
        } catch (IllegalArgumentException error) {
            throw new ApiException(400, "Task " + (index + 1) + ": choose a valid " + field + ".");
        }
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
