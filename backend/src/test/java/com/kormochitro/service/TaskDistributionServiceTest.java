package com.kormochitro.service;

import com.kormochitro.model.DistributionPlan;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class TaskDistributionServiceTest {

    private final TaskDistributionService service = new TaskDistributionService();

    @Test
    void createsTemplateAForThreeMembers() {
        DistributionPlan plan = service.createPreview(Arrays.asList("one", "two", "three"));

        assertEquals("A", plan.getTemplateKey());
        assertEquals(3, plan.getTeamSize());
        assertEquals(3, plan.getParentTasks().size());
    }

    @Test
    void createsTemplateBForFourMembers() {
        DistributionPlan plan = service.createPreview(Arrays.asList("one", "two", "three", "four"));

        assertEquals("B", plan.getTemplateKey());
        assertEquals(4, plan.getParentTasks().size());
    }

    @Test
    void createsTemplateCForFiveMembers() {
        DistributionPlan plan = service.createPreview(Arrays.asList("one", "two", "three", "four", "five"));

        assertEquals("C", plan.getTemplateKey());
        assertEquals(5, plan.getParentTasks().size());
    }

    @Test
    void givesOneParentTaskToEachMember() {
        List<String> members = Arrays.asList("one", "two", "three", "four");
        DistributionPlan plan = service.createPreview(members);
        Set<String> assignedMembers = new HashSet<>();

        for (int i = 0; i < plan.getParentTasks().size(); i++) {
            assignedMembers.add(plan.getParentTasks().get(i).getAssigneeId());
        }

        assertEquals(new HashSet<>(members), assignedMembers);
    }

    @Test
    void rejectsDuplicateMembers() {
        assertThrows(IllegalArgumentException.class,
                () -> service.createPreview(Arrays.asList("one", "one", "three")));
    }

    @Test
    void rejectsUnsupportedTeamSize() {
        assertThrows(IllegalArgumentException.class,
                () -> service.createPreview(Arrays.asList("one", "two")));
    }
}
