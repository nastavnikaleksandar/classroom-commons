// Read-only tools shared with other agent websites. The catalogue is public and the
// safety screen is a pure function, so any origin may call them. No teacher data is read.
import { AGE_GROUPS, SUBJECTS, PROJECTS } from "../js/data.js";
import * as engine from "../js/engine.js";

const shared = (actions, name, description, properties, required, execute) => actions.register({
  name, description, effect: "read", availability: "bridge", callerOrigins: ["*"],
  inputSchema: { type: "object", properties, required, additionalProperties: false }, execute,
});

export function registerActions(actions) {
  shared(actions, "search_resources",
    "Search Classroom Commons' catalogue of free STEM resources. Returns ids, titles, publishers and links.",
    {
      subject: { type: "string", enum: Object.keys(SUBJECTS), description: "Subject." },
      ageGroup: { type: "string", enum: Object.keys(AGE_GROUPS), description: "Age band." },
      query: { type: "string", maxLength: 100, description: "Keywords." },
      offlineOnly: { type: "boolean", description: "Only offline resources." },
    }, [], (args) => ({ resources: engine.searchResources(args) }));
  shared(actions, "find_projects",
    "List tested low-cost classroom activities for an age band, with materials, steps, expected results and the site's hazard screen.",
    {
      ageGroup: { type: "string", enum: Object.keys(AGE_GROUPS), description: "Age band." },
      subject: { type: "string", enum: Object.keys(SUBJECTS), description: "Subject." },
    }, ["ageGroup", "subject"], ({ ageGroup, subject }) => ({
      projects: PROJECTS.filter((p) => p.ages.includes(ageGroup) && p.subjects.includes(subject)).slice(0, 3).map((p) => {
        const project = engine.projectFromTemplate(p.id);
        const brief = { ageGroup, materials: project.materials, budget: 0, minutes: project.minutes, students: 4, groupSize: 4 };
        const { verdict, findings, disclaimer } = engine.safetyReview(brief, null, project);
        return { ...project, safety: { verdict, findings, disclaimer } };
      }),
    }));
}
