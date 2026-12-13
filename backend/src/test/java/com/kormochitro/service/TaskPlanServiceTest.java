package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class TaskPlanServiceTest {

    @Mock
    private SupabaseService supabaseService;

    @Test
    void createsPlanWithValidatedTaskValues() {
        TaskPlanService service = new TaskPlanService(supabaseService);
        UUID teamId = UUID.randomUUID();
        UUID memberId = UUID.randomUUID();

        Map<String, Object> task = new HashMap<>();
        task.put("title", "  Build dashboard ");
        task.put("description", "Interface");
        task.put("task_type", "code");
        task.put("effort_points", 3);
        task.put("deadline", "2026-12-20");
        task.put("assignee_id", memberId.toString());
        task.put("assign_reason", "Initial plan");

        Map<String, Object> input = new HashMap<>();
        input.put("tasks", List.of(task));

        service.createPlan("token", teamId, input);

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(supabaseService).callRpc(eq("token"), eq("create_task_plan"), captor.capture());

        List<?> savedTasks = (List<?>) captor.getValue().get("p_tasks");
        Map<?, ?> savedTask = (Map<?, ?>) savedTasks.get(0);

        assertEquals("Build dashboard", savedTask.get("title"));
        assertEquals("CODE", savedTask.get("task_type"));
        assertEquals(3, savedTask.get("effort_points"));
    }

    @Test
    void rejectsEffortOutsideDatabaseRange() {
        TaskPlanService service = new TaskPlanService(supabaseService);
        Map<String, Object> task = new HashMap<>();
        task.put("title", "Valid task");
        task.put("task_type", "CODE");
        task.put("effort_points", 9);
        task.put("deadline", "2026-12-20");
        task.put("assignee_id", UUID.randomUUID().toString());

        Map<String, Object> input = new HashMap<>();
        input.put("tasks", List.of(task));

        assertThrows(ApiException.class, () -> service.createPlan("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsDuplicateTaskIdsDuringRebalance() {
        TaskPlanService service = new TaskPlanService(supabaseService);
        UUID taskId = UUID.randomUUID();
        Map<String, Object> first = new HashMap<>();
        first.put("id", taskId.toString());
        first.put("assignee_id", UUID.randomUUID().toString());

        Map<String, Object> second = new HashMap<>();
        second.put("id", taskId.toString());
        second.put("assignee_id", UUID.randomUUID().toString());

        Map<String, Object> input = new HashMap<>();
        input.put("tasks", List.of(first, second));

        assertThrows(ApiException.class, () -> service.rebalancePlan("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsMissingPlanList() {
        TaskPlanService service = new TaskPlanService(supabaseService);
        assertThrows(ApiException.class,
                () -> service.createPlan("token", UUID.randomUUID(), new HashMap<>()));
        verifyNoInteractions(supabaseService);
    }
}
