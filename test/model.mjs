import {defaultProject,derive} from '../js/core/model.js';
const d=derive(defaultProject()); console.log(d.areas,d.q,d.warnings,d.floors[0].loops,d.floors[0].walls.length,d.edges.map(e=>[e.face,e.setback]),d.roofs.map(r=>[r.type,r.area,r.rise,r.cover]));
