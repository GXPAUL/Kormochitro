package com.kormochitro.controller;

import com.kormochitro.exception.ApiException;
import com.kormochitro.service.PortfolioService;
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
    private final PortfolioService portfolioService;

    public PortfolioController(SupabaseService supabaseService, PortfolioService portfolioService) {
        this.supabaseService = supabaseService;
        this.portfolioService = portfolioService;
    }

    @GetMapping("/students/{studentId}/portfolio")
    public Object getPortfolio(@PathVariable UUID studentId,
                               @RequestHeader(value = "Authorization", required = false) String authorization) {
        String token = supabaseService.checkUser(authorization);

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_student_id", studentId.toString());

        Object result = supabaseService.callRpc(token, "get_teacher_student_portfolio", parameters);

        if (!(result instanceof Map<?, ?>)) {
            throw new ApiException(502, "The student portfolio could not be read.");
        }

        Map<String, Object> report = new HashMap<>();
        Map<?, ?> rawReport = (Map<?, ?>) result;

        for (Map.Entry<?, ?> entry : rawReport.entrySet()) {
            report.put(String.valueOf(entry.getKey()), entry.getValue());
        }

        report.put("javaSummary", portfolioService.buildSummary(report));
        return report;
    }
}
