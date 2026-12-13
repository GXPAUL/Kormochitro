package com.kormochitro.controller;

import com.kormochitro.dto.AuthRequest;
import com.kormochitro.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody AuthRequest request, HttpServletRequest httpRequest) {
        return authService.login(request.getLoginId(), request.getPassword(), httpRequest.getRemoteAddr());
    }

    @PostMapping("/register")
    public Map<String, Object> register(@RequestBody AuthRequest request) {
        return authService.register(
                request.getLoginId(),
                request.getName(),
                request.getEmail(),
                request.getPassword()
        );
    }
}
