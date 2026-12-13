package com.kormochitro.service;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class PortfolioServiceTest {

    private final PortfolioService service = new PortfolioService();

    @Test
    void countsProjectsTasksAndSkillLevels() {
        Map<String, Object> student = new HashMap<>();
        student.put("name", "Test Student");
        student.put("loginId", "123");

        Map<String, Object> taskOne = new HashMap<>();
        taskOne.put("title", "Java code");
        taskOne.put("taskType", "CODE");
        taskOne.put("status", "COMPLETED");

        Map<String, Object> taskTwo = new HashMap<>();
        taskTwo.put("title", "Another code task");
        taskTwo.put("taskType", "CODE");
        taskTwo.put("status", "COMPLETED");

        List<Map<String, Object>> tasks = new ArrayList<>();
        tasks.add(taskOne);
        tasks.add(taskTwo);

        Map<String, Object> project = new HashMap<>();
        project.put("id", "project-1");
        project.put("title", "Test project");
        project.put("assignmentType", "LAB_PROJECT");
        project.put("tasks", tasks);

        List<Map<String, Object>> projects = new ArrayList<>();
        projects.add(project);

        Map<String, Object> report = new HashMap<>();
        report.put("student", student);
        report.put("projects", projects);
        report.put("sampleProjects", new ArrayList<>());

        Map<String, Object> summary = service.buildSummary(report);

        assertEquals(1, summary.get("projectCount"));
        assertEquals(2, summary.get("completedTaskCount"));
        assertEquals(1, summary.get("labProjectCount"));

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> skills = (List<Map<String, Object>>) summary.get("skills");

        assertEquals(1, skills.size());
        assertEquals("CODE", skills.get(0).get("taskType"));
        assertEquals("Beginner", skills.get(0).get("level"));
    }
}
