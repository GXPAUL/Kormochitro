package com.kormochitro.controller;

import com.kormochitro.exception.ApiException;
import com.kormochitro.service.RosterService;
import com.kormochitro.service.SupabaseService;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/assignments")
public class RosterImportController {

    private final SupabaseService supabaseService;
    private final RosterService rosterService;

    public RosterImportController(SupabaseService supabaseService, RosterService rosterService) {
        this.supabaseService = supabaseService;
        this.rosterService = rosterService;
    }

    @PostMapping("/{assignmentId}/roster")
    public Object importRoster(
            @PathVariable UUID assignmentId,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, Object> body) {

        String token = supabaseService.checkUser(authorization);
        Object csvValue = body.get("csv");

        if (!(csvValue instanceof String)) {
            throw new ApiException(400, "Choose a CSV file containing student rows.");
        }

        List<Map<String, Object>> students = rosterService.parseCsv((String) csvValue);

        Map<String, Object> parameters = new HashMap<>();
        parameters.put("p_assignment_id", assignmentId.toString());
        parameters.put("p_rows", students);

        return supabaseService.callRpc(token, "import_assignment_roster", parameters);
    }
}
