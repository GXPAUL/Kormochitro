package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TeamServiceTest {

    @Mock
    private SupabaseService supabaseService;

    @Test
    void createsTeamWithTrimmedDetails() {
        TeamService service = new TeamService(supabaseService);
        UUID assignmentId = UUID.randomUUID();
        Map<String, Object> input = new HashMap<>();
        input.put("name", "  Team Alpha  ");
        input.put("topic", "  Campus App  ");

        service.createTeam("token", assignmentId, input);

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(supabaseService).callRpc(eq("token"), eq("create_team_and_join"), captor.capture());
        assertEquals("Team Alpha", captor.getValue().get("p_name"));
        assertEquals("Campus App", captor.getValue().get("p_topic"));
        assertEquals(assignmentId.toString(), captor.getValue().get("p_assignment_id"));
    }

    @Test
    void rejectsShortTeamName() {
        TeamService service = new TeamService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("name", "A");
        input.put("topic", "Campus App");

        assertThrows(ApiException.class,
                () -> service.createTeam("token", UUID.randomUUID(), input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void joinsTeamUsingTeamId() {
        TeamService service = new TeamService(supabaseService);
        UUID teamId = UUID.randomUUID();

        service.joinTeam("token", teamId);

        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(supabaseService).callRpc(eq("token"), eq("join_team_by_id"), captor.capture());
        assertEquals(teamId.toString(), captor.getValue().get("p_team_id"));
    }

    @Test
    void looksUpAssignmentAndJoinableTeams() {
        TeamService service = new TeamService(supabaseService);
        String assignmentId = UUID.randomUUID().toString();

        Map<String, Object> assignment = new HashMap<>();
        assignment.put("id", assignmentId);
        Map<String, Object> team = new HashMap<>();
        team.put("id", UUID.randomUUID().toString());

        when(supabaseService.callRpc(eq("token"), eq("lookup_assignment_by_code"), eq(Map.of("p_join_code", "KRM-ABCD"))))
                .thenReturn(List.of(assignment));
        when(supabaseService.callRpc(eq("token"), eq("list_joinable_teams"), eq(Map.of("p_assignment_id", assignmentId))))
                .thenReturn(List.of(team));

        Map<String, Object> input = new HashMap<>();
        input.put("joinCode", " krm-abcd ");

        Map<String, Object> result = service.lookupAssignment("token", input);

        assertEquals(assignment, result.get("assignment"));
        assertEquals(List.of(team), result.get("teams"));
    }

    @Test
    void rejectsEmptyJoinCode() {
        TeamService service = new TeamService(supabaseService);
        Map<String, Object> input = new HashMap<>();
        input.put("joinCode", " ");

        assertThrows(ApiException.class, () -> service.lookupAssignment("token", input));
        verifyNoInteractions(supabaseService);
    }

    @Test
    void rejectsInvalidAssignmentIdBeforeListingTeams() {
        TeamService service = new TeamService(supabaseService);
        when(supabaseService.callRpc(eq("token"), eq("lookup_assignment_by_code"), eq(Map.of("p_join_code", "KRM-ABCD"))))
                .thenReturn(List.of(Map.of("id", "not-a-uuid")));

        Map<String, Object> input = Map.of("joinCode", "KRM-ABCD");

        assertThrows(ApiException.class, () -> service.lookupAssignment("token", input));
        verify(supabaseService).callRpc(eq("token"), eq("lookup_assignment_by_code"), eq(Map.of("p_join_code", "KRM-ABCD")));
    }

    @Test
    void rejectsInvalidTeamLookupResponse() {
        TeamService service = new TeamService(supabaseService);
        String assignmentId = UUID.randomUUID().toString();
        when(supabaseService.callRpc(eq("token"), eq("lookup_assignment_by_code"), eq(Map.of("p_join_code", "KRM-ABCD"))))
                .thenReturn(List.of(Map.of("id", assignmentId)));
        when(supabaseService.callRpc(eq("token"), eq("list_joinable_teams"), eq(Map.of("p_assignment_id", assignmentId))))
                .thenReturn("unexpected");

        assertThrows(ApiException.class,
                () -> service.lookupAssignment("token", Map.of("joinCode", "KRM-ABCD")));
    }
}
