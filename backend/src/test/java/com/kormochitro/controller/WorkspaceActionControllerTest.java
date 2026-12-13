package com.kormochitro.controller;

import com.kormochitro.service.SupabaseService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WorkspaceActionControllerTest {

    @Mock
    private SupabaseService supabaseService;

    @InjectMocks
    private WorkspaceActionController controller;

    @Test
    void markAllNotificationsReadUsesSignedInUserId() {
        String token = "access-token";
        String userId = "252015186";

        when(supabaseService.checkUser("Bearer test")).thenReturn(token);
        when(supabaseService.getAuthenticatedUserId(token)).thenReturn(userId);

        Map<String, String> result = controller.markAllNotificationsRead("Bearer test");

        assertEquals("updated", result.get("status"));

        ArgumentCaptor<Map<String, Object>> values = ArgumentCaptor.forClass(Map.class);

        verify(supabaseService).updateRows(
                eq(token),
                eq("notifications"),
                eq("recipient_id=eq." + userId + "&read_at=is.null"),
                values.capture()
        );

        assertNotNull(values.getValue().get("read_at"));
    }
}
