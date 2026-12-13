package com.kormochitro.model;

import java.util.List;

public class ParentTask {
    private String code;
    private String title;
    private List<TaskDefinition> tasks;
    private String assigneeId;

    public ParentTask(String code, String title, List<TaskDefinition> tasks) {
        this.code = code;
        this.title = title;
        this.tasks = tasks;
    }

    public String getCode() { return code; }
    public String getTitle() { return title; }
    public List<TaskDefinition> getTasks() { return tasks; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String assigneeId) { this.assigneeId = assigneeId; }
}
