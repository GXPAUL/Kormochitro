package com.kormochitro.controller;

import com.kormochitro.service.PortfolioService;
import com.kormochitro.service.SupabaseService;
import com.kormochitro.service.TeacherPortfolioService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/teacher")
public class PortfolioController {

    private final SupabaseService supabaseService;
    private final TeacherPortfolioService teacherPortfolioService;
    private final PortfolioService portfolioService;

    public PortfolioController(SupabaseService supabaseService,
                               TeacherPortfolioService teacherPortfolioService,
                               PortfolioService portfolioService) {
        this.supabaseService = supabaseService;
        this.teacherPortfolioService = teacherPortfolioService;
        this.portfolioService = portfolioService;
    }

    @GetMapping("/students/{studentId}/portfolio")
    public Object getPortfolio(@PathVariable UUID studentId,
                               @RequestHeader(value = "Authorization", required = false) String authorization) {
        String token = supabaseService.checkUser(authorization);
        String teacherId = supabaseService.getAuthenticatedUserId(token);

        Map<String, Object> report =
                teacherPortfolioService.loadReport(token, teacherId, studentId);
        report.put("javaSummary", portfolioService.buildSummary(report));
        return report;
    }
}
