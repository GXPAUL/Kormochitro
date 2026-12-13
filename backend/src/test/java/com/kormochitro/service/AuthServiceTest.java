package com.kormochitro.service;

import com.kormochitro.exception.ApiException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertThrows;

class AuthServiceTest {

    private final AuthService service = new AuthService();

    @Test
    void rejectsEmptyLoginBeforeCallingSupabase() {
        assertThrows(ApiException.class, () -> service.login("", "password", "127.0.0.1"));
    }

    @Test
    void rejectsInvalidStudentIdDuringRegistration() {
        assertThrows(ApiException.class,
                () -> service.register("A", "Test Student", "test@example.com", "password"));
    }

    @Test
    void rejectsInvalidNameDuringRegistration() {
        assertThrows(ApiException.class,
                () -> service.register("123-15-123", "A", "test@example.com", "password"));
    }
}
