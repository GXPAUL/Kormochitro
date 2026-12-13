package com.kormochitro.controller;

import com.kormochitro.service.SupabaseService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/teacher")
public class PortfolioController {

    private final SupabaseService supabaseService;

    public PortfolioController(SupabaseService supabaseService) {
        this.supabaseService = supabaseService;
    }

    @GetMapping("/students/{studentId}/portfolio")
    public Object getPortfolio(@PathVariable UUID studentId,
                               @RequestHeader(value = "Authorization", required = false) String authorization) {
        String token = supabaseService.checkUser(authorization);

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_student_id", studentId.toString());

        return supabaseService.callRpc(token, "get_teacher_student_portfolio", parameters);
    }
}
