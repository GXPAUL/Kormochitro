package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class SupabaseServiceTest {

    @Test
    void rejectsDatabaseFunctionsThatAreNotOnTheApprovedList() {
        SupabaseService service = new SupabaseService();

        ApiException error = assertThrows(ApiException.class,
                () -> service.callRpc("token", "unapproved_function", Map.of()));

        assertEquals(404, error.getStatusCode());
    }

    @Test
    void rejectsTablesThatAreNotOnTheApprovedList() {
        SupabaseService service = new SupabaseService();

        ApiException error = assertThrows(ApiException.class,
                () -> service.selectRows("token", "users;drop table profiles", "select=*"));

        assertEquals(404, error.getStatusCode());
    }

    @Test
    void reportsMissingSupabaseSettingsBeforeARead() {
        SupabaseService service = new SupabaseService();

        ApiException error = assertThrows(ApiException.class,
                () -> service.selectRows("token", "profiles", "select=id"));

        assertEquals(503, error.getStatusCode());
    }

    @Test
    void reportsMissingSupabaseSettingsBeforeAnUpdate() {
        SupabaseService service = new SupabaseService();

        ApiException error = assertThrows(ApiException.class,
                () -> service.updateRows("token", "profiles", "id=eq.123", Map.of("full_name", "Test")));

        assertEquals(503, error.getStatusCode());
    }

}
