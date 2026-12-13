package com.kormochitro.controller;

import com.kormochitro.service.SupabaseService;
import com.kormochitro.service.TaskDistributionService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TaskDistributionControllerTest {

    @Mock
    private SupabaseService supabaseService;

    @Test
    void generatesTheParentAssignmentInJavaAndSendsItToDatabase() {
        UUID teamId = UUID.randomUUID();
        String studentOne = UUID.randomUUID().toString();
        String studentTwo = UUID.randomUUID().toString();
        String studentThree = UUID.randomUUID().toString();

        List<Map<String, Object>> members = List.of(
                Map.of("user_id", studentOne),
                Map.of("user_id", studentTwo),
                Map.of("user_id", studentThree)
        );

        when(supabaseService.checkUser("Bearer test-token")).thenReturn("access-token");
        when(supabaseService.selectRows(
                eq("access-token"),
                eq("team_members"),
                eq("select=user_id&team_id=eq." + teamId + "&order=user_id.asc")
        )).thenReturn(members);

        TaskDistributionController controller = new TaskDistributionController(
                new TaskDistributionService(),
                supabaseService
        );

        controller.generate(teamId, "Bearer test-token");

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(supabaseService).callRpc(
                eq("access-token"),
                eq("save_team_task_distribution_java"),
                captor.capture()
        );

        assertEquals(teamId.toString(), captor.getValue().get("p_team_id"));

        List<Map<String, Object>> assignments =
                (List<Map<String, Object>>) captor.getValue().get("p_parent_assignments");

        Set<String> codes = new HashSet<>();
        Set<String> assignees = new HashSet<>();

        for (Map<String, Object> assignment : assignments) {
            codes.add(String.valueOf(assignment.get("parent_code")));
            assignees.add(String.valueOf(assignment.get("assignee_id")));
        }

        assertEquals(Set.of("A1", "A2", "A3"), codes);
        assertEquals(Set.of(studentOne, studentTwo, studentThree), assignees);
    }
}
