package com.kormochitro.service;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class PortfolioService {

    private final Map<String, String[]> skillDefinitions = new HashMap<>();

    public PortfolioService() {
        skillDefinitions.put("CODE", new String[]{"Programming & logic", "Implementation, application logic and data handling"});
        skillDefinitions.put("DESIGN", new String[]{"Design & visual communication", "Interfaces, layout and visual structure"});
        skillDefinitions.put("DOCUMENT", new String[]{"Technical documentation", "Reports, structured writing and project documentation"});
        skillDefinitions.put("CALCULATION", new String[]{"Quantitative analysis", "Calculations, data interpretation and analytical work"});
        skillDefinitions.put("PRESENTATION", new String[]{"Presentation & communication", "Slides, demonstrations and explaining project work"});
        skillDefinitions.put("OTHER", new String[]{"Applied problem-solving", "Testing, validation and other practical work"});
    }

    public Map<String, Object> buildSummary(Map<String, Object> report) {
        Map<String, Object> student = getMap(report.get("student"));

        List<Map<String, Object>> projects = new ArrayList<>();
        addProjects(projects, report.get("projects"), false);
        addProjects(projects, report.get("sampleProjects"), true);

        List<Map<String, Object>> tasks = new ArrayList<>();

        for (Map<String, Object> project : projects) {
            List<Map<String, Object>> projectTasks = getMapList(project.get("tasks"));

            for (Map<String, Object> task : projectTasks) {
                Map<String, Object> taskCopy = new HashMap<>(task);
                taskCopy.put("projectId", project.get("id"));
                taskCopy.put("projectTitle", project.get("title"));
                taskCopy.put("assignmentType", project.get("assignmentType"));
                taskCopy.put("courseName", project.getOrDefault("courseName", project.getOrDefault("courseLabel", "")));
                taskCopy.put("isDemo", project.get("isDemo"));
                tasks.add(taskCopy);
            }
        }

        Map<String, Integer> completedCounts = new HashMap<>();
        Map<String, Integer> recordedCounts = new HashMap<>();
        Map<String, Integer> sampleCounts = new HashMap<>();
        Set<String> taskTypes = new HashSet<>();

        int completedTaskCount = 0;
        int recordedCompletedTaskCount = 0;
        int sampleCompletedTaskCount = 0;
        int activeTaskCount = 0;

        for (Map<String, Object> task : tasks) {
            boolean completed = "COMPLETED".equals(task.get("status"));
            boolean sample = Boolean.TRUE.equals(task.get("isDemo"));

            if (!completed) {
                activeTaskCount++;
                continue;
            }

            completedTaskCount++;
            String taskType = String.valueOf(task.get("taskType"));

            if (!skillDefinitions.containsKey(taskType)) {
                if (sample) {
                    sampleCompletedTaskCount++;
                } else {
                    recordedCompletedTaskCount++;
                }
                continue;
            }

            taskTypes.add(taskType);
            addCount(completedCounts, taskType);

            if (sample) {
                sampleCompletedTaskCount++;
                addCount(sampleCounts, taskType);
            } else {
                recordedCompletedTaskCount++;
                addCount(recordedCounts, taskType);
            }
        }

        List<Map<String, Object>> skills = new ArrayList<>();

        for (String taskType : taskTypes) {
            String[] definition = skillDefinitions.get(taskType);
            int completed = getCount(completedCounts, taskType);
            int recorded = getCount(recordedCounts, taskType);
            int sample = getCount(sampleCounts, taskType);

            Map<String, Object> skill = new HashMap<>();
            skill.put("taskType", taskType);
            skill.put("label", definition[0]);
            skill.put("detail", definition[1]);
            skill.put("completedCount", completed);
            skill.put("recordedCount", recorded);
            skill.put("sampleCount", sample);
            skill.put("level", getSkillLevel(completed));
            skills.add(skill);
        }

        Collections.sort(skills, new Comparator<Map<String, Object>>() {
            @Override
            public int compare(Map<String, Object> first, Map<String, Object> second) {
                int firstCount = (Integer) first.get("completedCount");
                int secondCount = (Integer) second.get("completedCount");

                if (firstCount != secondCount) {
                    return secondCount - firstCount;
                }

                return String.valueOf(first.get("label")).compareTo(String.valueOf(second.get("label")));
            }
        });

        int recordedProjectCount = 0;
        int sampleProjectCount = 0;
        int presentationProjectCount = 0;
        int labProjectCount = 0;

        for (Map<String, Object> project : projects) {
            if (Boolean.TRUE.equals(project.get("isDemo"))) {
                sampleProjectCount++;
            } else {
                recordedProjectCount++;
            }

            if ("PRESENTATION".equals(project.get("assignmentType"))) {
                presentationProjectCount++;
            }

            if ("LAB_PROJECT".equals(project.get("assignmentType"))) {
                labProjectCount++;
            }
        }

        List<String> strongestSkills = new ArrayList<>();

        for (int i = 0; i < skills.size() && i < 3; i++) {
            strongestSkills.add(String.valueOf(skills.get(i).get("label")));
        }

        String studentName = String.valueOf(student.getOrDefault("name", "This student"));
        String summary = studentName + " has " + projects.size()
                + " portfolio projects across " + presentationProjectCount
                + " presentation-based and " + labProjectCount + " lab-project entries. "
                + completedTaskCount + " task items are marked completed in this preview: "
                + recordedCompletedTaskCount + " from connected assignment records and "
                + sampleCompletedTaskCount + " from clearly labelled sample showcases. ";

        if (strongestSkills.size() > 0) {
            summary += "The most represented areas are " + String.join(", ", strongestSkills) + ".";
        } else {
            summary += "No completed task types are recorded yet.";
        }

        Map<String, Object> result = new HashMap<>();
        result.put("student", student);
        result.put("projects", projects);
        result.put("tasks", tasks);
        result.put("skills", skills);
        result.put("summary", summary);
        result.put("projectCount", projects.size());
        result.put("recordedProjectCount", recordedProjectCount);
        result.put("sampleProjectCount", sampleProjectCount);
        result.put("presentationProjectCount", presentationProjectCount);
        result.put("labProjectCount", labProjectCount);
        result.put("taskCount", tasks.size());
        result.put("completedTaskCount", completedTaskCount);
        result.put("recordedCompletedTaskCount", recordedCompletedTaskCount);
        result.put("sampleCompletedTaskCount", sampleCompletedTaskCount);
        result.put("activeTaskCount", activeTaskCount);
        result.put("generatedAt", report.get("generatedAt"));

        return result;
    }

    private void addProjects(List<Map<String, Object>> target, Object source, boolean sample) {
        List<Map<String, Object>> sourceProjects = getMapList(source);

        for (Map<String, Object> project : sourceProjects) {
            Map<String, Object> copy = new HashMap<>(project);
            copy.put("isDemo", sample);
            target.add(copy);
        }
    }

    private List<Map<String, Object>> getMapList(Object value) {
        List<Map<String, Object>> result = new ArrayList<>();

        if (!(value instanceof List<?>)) {
            return result;
        }

        for (Object item : (List<?>) value) {
            if (item instanceof Map<?, ?>) {
                Map<?, ?> source = (Map<?, ?>) item;
                Map<String, Object> copy = new HashMap<>();

                for (Map.Entry<?, ?> entry : source.entrySet()) {
                    copy.put(String.valueOf(entry.getKey()), entry.getValue());
                }

                result.add(copy);
            }
        }

        return result;
    }

    private Map<String, Object> getMap(Object value) {
        Map<String, Object> result = new HashMap<>();

        if (value instanceof Map<?, ?>) {
            Map<?, ?> source = (Map<?, ?>) value;

            for (Map.Entry<?, ?> entry : source.entrySet()) {
                result.put(String.valueOf(entry.getKey()), entry.getValue());
            }
        }

        return result;
    }

    private void addCount(Map<String, Integer> counts, String taskType) {
        int current = getCount(counts, taskType);
        counts.put(taskType, current + 1);
    }

    private int getCount(Map<String, Integer> counts, String taskType) {
        Integer count = counts.get(taskType);

        if (count == null) {
            return 0;
        }

        return count;
    }

    private String getSkillLevel(int count) {
        if (count == 0) return "No recorded activity";
        if (count <= 2) return "Beginner";
        if (count <= 5) return "Developing";
        if (count <= 9) return "Proficient";
        return "Advanced";
    }
}
