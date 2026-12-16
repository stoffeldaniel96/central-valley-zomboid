// First domain adapter. Route availability as reported or explicitly
// remembered, never the live condition or uncommunicated attribution.
import {propertyAssessments} from "./actor-property-deltas.mjs";
import {navigationReportMemory,recalledNavigationBeliefBinding} from "./navigation-memory.mjs";
import {projectAcceptedNavigationReport} from "./navigation-reports.mjs";

export function routeAvailabilityAssessments({world,reports,memory,topologyVersion,mode}) {
  if (!reports.boundTo(world) || !memory.boundTo(world)) throw Error("Foreign route authority");
  const {configuration:{reportProfile,memoryProfile}} = recalledNavigationBeliefBinding(memory,reports);
  if (reportProfile.topologyVersion !== topologyVersion || typeof mode !== "string" || !mode)
    throw Error("Invalid route property profile");
  return propertyAssessments(world,{
    id:"he.property.route-availability",version:1,policy:{type:"boolean"},
    configuration:{reports:reportProfile.id,memory:memoryProfile.id,topologyVersion,mode},
    read(w,{actor,event}) {
      const recalled = event.activityId === "shared.typed-memory.v1";
      const r = recalled ? memory.readRecall(actor,event.id)
        : projectAcceptedNavigationReport(w,reportProfile,event.id,actor);
      const v = recalled ? r.content : r.values;
      if (recalled && r.binding !== navigationReportMemory ||
          v.topologyVersion !== topologyVersion || v.mode !== mode) throw Error("Incompatible route source");
      return {subject:v.edge,source:recalled ? "memorized" : "reported",
        value:v.available,observedAt:v.observedAt,confidence:r.confidence};
    }
  });
}
