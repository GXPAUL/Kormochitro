package com.kormochitro.service;

import com.kormochitro.model.DistributionPlan;
import com.kormochitro.model.ParentTask;
import com.kormochitro.model.TaskDefinition;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class TaskDistributionService {

    public DistributionPlan createPreview(List<String> memberIds) {
        if (memberIds == null) {
            throw new IllegalArgumentException("Team members are required.");
        }

        int teamSize = memberIds.size();

        if (teamSize < 3 || teamSize > 5) {
            throw new IllegalArgumentException("Task distribution supports teams of 3, 4 or 5 members only.");
        }

        Set<String> uniqueMembers = new HashSet<>();

        for (String memberId : memberIds) {
            if (memberId == null || memberId.trim().isEmpty()) {
                throw new IllegalArgumentException("Every team member must have a valid ID.");
            }

            if (!uniqueMembers.add(memberId)) {
                throw new IllegalArgumentException("A team member cannot appear more than once.");
            }
        }

        List<ParentTask> parentTasks = getTemplate(teamSize);
        Collections.shuffle(parentTasks);

        for (int i = 0; i < parentTasks.size(); i++) {
            parentTasks.get(i).setAssigneeId(memberIds.get(i));
        }

        String templateKey = "A";
        if (teamSize == 4) {
            templateKey = "B";
        } else if (teamSize == 5) {
            templateKey = "C";
        }

        return new DistributionPlan(templateKey, teamSize, parentTasks);
    }

    private List<ParentTask> getTemplate(int teamSize) {
        List<ParentTask> parents = new ArrayList<>();

        if (teamSize == 3) {
            parents.add(parent("A1", "Planning & System Design",
                    task("Requirement Analysis & Problem Identification", "Identify the problem, users and project requirements.", "DOCUMENT"),
                    task("System Architecture Design", "Define the main components and how they interact.", "DESIGN"),
                    task("UML Design", "Prepare the UML diagrams needed to explain the system.", "DESIGN")));

            parents.add(parent("A2", "Development & Implementation",
                    task("Database Design & Management", "Design the data model and plan how data is stored and managed.", "CODE"),
                    task("Frontend / User Interface Development", "Build the user-facing screens and interactions.", "CODE"),
                    task("Backend & Core Logic Development", "Implement the application logic and backend behaviour.", "CODE")));

            parents.add(parent("A3", "Testing & Project Finalization",
                    task("Algorithm & Data Structure Implementation", "Implement the algorithms and data structures required by the project.", "CODE"),
                    task("Testing, Debugging & Validation", "Test the system, identify defects and verify expected behaviour.", "OTHER"),
                    task("Technical Documentation & Project Report", "Document the implementation and prepare the technical report.", "DOCUMENT")));
        }

        if (teamSize == 4) {
            parents.add(parent("B1", "Planning & Architecture",
                    task("Requirement Analysis & Problem Identification", "Identify the problem, users and project requirements.", "DOCUMENT"),
                    task("System Architecture & UML Design", "Define the system structure and prepare its UML diagrams.", "DESIGN")));

            parents.add(parent("B2", "Database & Backend",
                    task("Database Design & Management", "Design the data model and plan how data is stored and managed.", "CODE"),
                    task("Backend & Core Logic Development", "Implement the application logic and backend behaviour.", "CODE")));

            parents.add(parent("B3", "Frontend & Algorithms",
                    task("Frontend / User Interface Development", "Build the user-facing screens and interactions.", "CODE"),
                    task("Algorithm & Data Structure Implementation", "Implement the algorithms and data structures required by the project.", "CODE")));

            parents.add(parent("B4", "Testing & Documentation",
                    task("Testing, Debugging & Validation", "Test the system, identify defects and verify expected behaviour.", "OTHER"),
                    task("Technical Documentation & Project Report", "Document the implementation and prepare the technical report.", "DOCUMENT")));
        }

        if (teamSize == 5) {
            parents.add(parent("C1", "Planning & Requirements",
                    task("Requirement Analysis & Problem Identification", "Identify the problem, users and project requirements.", "DOCUMENT"),
                    task("Project Scope & Feasibility Analysis", "Define project boundaries and assess feasibility.", "DOCUMENT")));

            parents.add(parent("C2", "System Design",
                    task("System Architecture Design", "Define the main components and how they interact.", "DESIGN"),
                    task("UML Design", "Prepare the UML diagrams needed to explain the system.", "DESIGN")));

            parents.add(parent("C3", "Development",
                    task("Frontend / User Interface Development", "Build the user-facing screens and interactions.", "CODE"),
                    task("Backend & Core Logic Development", "Implement the application logic and backend behaviour.", "CODE")));

            parents.add(parent("C4", "Database & Technical Implementation",
                    task("Database Design & Management", "Design the data model and plan how data is stored and managed.", "CODE"),
                    task("Algorithm & Data Structure Implementation", "Implement the algorithms and data structures required by the project.", "CODE")));

            parents.add(parent("C5", "Quality & Finalization",
                    task("Testing, Debugging & Validation", "Test the system, identify defects and verify expected behaviour.", "OTHER"),
                    task("Technical Documentation & Project Report", "Document the implementation and prepare the technical report.", "DOCUMENT")));
        }

        return parents;
    }

    private ParentTask parent(String code, String title, TaskDefinition... tasks) {
        List<TaskDefinition> taskList = new ArrayList<>();

        for (TaskDefinition task : tasks) {
            taskList.add(task);
        }

        return new ParentTask(code, title, taskList);
    }

    private TaskDefinition task(String title, String description, String taskType) {
        return new TaskDefinition(title, description, taskType);
    }
}
