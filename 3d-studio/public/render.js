import {render,studioGeometry,studioPlates,renderPreviewFrame,clearSources} from './scene.js';
window.exportMovie=render;
Object.assign(window,{studioGeometry,studioPlates,renderPreviewFrame,clearSources});
