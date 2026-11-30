'use strict';
/* The workspace view hosting the board. The board (React and Chakra UI)
   is required when the view opens, not at load: esbuild bundles it either
   way, and the plugin's entry stays loadable by plain node in the tests. */

const { ItemView } = require('obsidian');
const { VIEW_TYPE } = require('./constants');

class NudgeView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.navigation = true;
  }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return 'Nudge'; }
  getIcon() { return 'bell'; }

  async onOpen() {
    const { mountBoard } = require('./board');
    this.ctl = mountBoard(this);
    this.appCtl = this.ctl;
    await this.ctl.start();
  }

  async onClose() {
    if (this.ctl) { this.ctl.stop(); this.ctl = null; this.appCtl = null; }
  }
}

module.exports = { NudgeView };
