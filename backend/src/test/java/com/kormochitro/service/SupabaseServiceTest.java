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
}
