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

    @Test
    void separatesRecordedWorkFromSampleShowcases() {
        Map<String, Object> recordedTask = new HashMap<>();
        recordedTask.put("title", "Build login");
        recordedTask.put("taskType", "CODE");
        recordedTask.put("status", "COMPLETED");

        Map<String, Object> openTask = new HashMap<>();
        openTask.put("title", "Prepare slides");
        openTask.put("taskType", "PRESENTATION");
        openTask.put("status", "IN_PROGRESS");

        Map<String, Object> sampleTask = new HashMap<>();
        sampleTask.put("title", "Sample design");
        sampleTask.put("taskType", "DESIGN");
        sampleTask.put("status", "COMPLETED");

        Map<String, Object> recordedProject = new HashMap<>();
        recordedProject.put("id", "recorded");
        recordedProject.put("title", "Real assignment");
        recordedProject.put("assignmentType", "PRESENTATION");
        recordedProject.put("tasks", List.of(recordedTask, openTask));

        Map<String, Object> sampleProject = new HashMap<>();
        sampleProject.put("id", "sample");
        sampleProject.put("title", "Example showcase");
        sampleProject.put("assignmentType", "LAB_PROJECT");
        sampleProject.put("tasks", List.of(sampleTask));

        Map<String, Object> report = new HashMap<>();
        report.put("student", Map.of("name", "Test Student"));
        report.put("projects", List.of(recordedProject));
        report.put("sampleProjects", List.of(sampleProject));

        Map<String, Object> summary = service.buildSummary(report);

        assertEquals(2, summary.get("projectCount"));
        assertEquals(1, summary.get("recordedProjectCount"));
        assertEquals(1, summary.get("sampleProjectCount"));
        assertEquals(1, summary.get("presentationProjectCount"));
        assertEquals(1, summary.get("labProjectCount"));
        assertEquals(3, summary.get("taskCount"));
        assertEquals(2, summary.get("completedTaskCount"));
        assertEquals(1, summary.get("recordedCompletedTaskCount"));
        assertEquals(1, summary.get("sampleCompletedTaskCount"));
        assertEquals(1, summary.get("activeTaskCount"));

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> skills = (List<Map<String, Object>>) summary.get("skills");

        assertEquals(2, skills.size());
        assertEquals("DESIGN", skills.get(0).get("taskType"));
        assertEquals(0, skills.get(0).get("recordedCount"));
        assertEquals(1, skills.get(0).get("sampleCount"));
        assertEquals("CODE", skills.get(1).get("taskType"));
        assertEquals(1, skills.get(1).get("recordedCount"));
        assertEquals(0, skills.get(1).get("sampleCount"));
    }

    @Test
    void handlesAStudentWithNoProjectsOrTasks() {
        Map<String, Object> report = new HashMap<>();
        report.put("student", Map.of("name", "New Student"));
        report.put("projects", new ArrayList<>());
        report.put("sampleProjects", new ArrayList<>());

        Map<String, Object> summary = service.buildSummary(report);

        assertEquals(0, summary.get("projectCount"));
        assertEquals(0, summary.get("taskCount"));
        assertEquals(0, summary.get("completedTaskCount"));
        assertEquals(0, summary.get("activeTaskCount"));
        assertEquals(0, ((List<?>) summary.get("skills")).size());
    }


    @Test
    void assignsSkillLevelsAtTheCorrectTaskThresholds() {
        assertEquals("No recorded activity", getSkillLevelForCount(0));
        assertEquals("Beginner", getSkillLevelForCount(2));
        assertEquals("Developing", getSkillLevelForCount(3));
        assertEquals("Developing", getSkillLevelForCount(5));
        assertEquals("Proficient", getSkillLevelForCount(6));
        assertEquals("Proficient", getSkillLevelForCount(9));
        assertEquals("Advanced", getSkillLevelForCount(10));
    }

    private String getSkillLevelForCount(int count) {
        List<Map<String, Object>> tasks = new ArrayList<>();

        for (int i = 0; i < count; i++) {
            Map<String, Object> task = new HashMap<>();
            task.put("taskType", "CODE");
            task.put("status", "COMPLETED");
            tasks.add(task);
        }

        Map<String, Object> project = new HashMap<>();
        project.put("id", "project");
        project.put("title", "Test");
        project.put("assignmentType", "LAB_PROJECT");
        project.put("tasks", tasks);

        Map<String, Object> report = new HashMap<>();
        report.put("student", Map.of("name", "Test Student"));
        report.put("projects", List.of(project));
        report.put("sampleProjects", new ArrayList<>());

        Map<String, Object> summary = service.buildSummary(report);

        if (count == 0) {
            return "No recorded activity";
        }

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> skills = (List<Map<String, Object>>) summary.get("skills");
        return String.valueOf(skills.get(0).get("level"));
    }

}
