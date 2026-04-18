import { App, Notice, Plugin, PluginSettingTab, Setting, WorkspaceLeaf } from "obsidian";

type ArrangeMode = "fixed" | "equal";

interface HorizontalNotesSettings {
  paneWidth: number;
  minPaneWidth: number;
  maxPaneWidth: number;
  gapSize: number;
  maxColumns: number;
  autoArrange: boolean;
  autoArrangeMode: ArrangeMode;
}

const DEFAULT_SETTINGS: HorizontalNotesSettings = {
  paneWidth: 700,
  minPaneWidth: 300,
  maxPaneWidth: 1600,
  gapSize: 8,
  maxColumns: 0,
  autoArrange: false,
  autoArrangeMode: "fixed",
};

export default class HorizontalNotesPlugin extends Plugin {
  settings: HorizontalNotesSettings;
  private styleEl: HTMLStyleElement;
  private arrangeGuard = false;

  async onload() {
    await this.loadSettings();

    this.styleEl = document.createElement("style");
    this.styleEl.id = "horizontal-notes-styles";
    document.head.appendChild(this.styleEl);

    this.addCommand({
      id: "arrange-fixed-width",
      name: "Arrange panes horizontally (fixed width)",
      callback: () => this.arrange("fixed"),
    });

    this.addCommand({
      id: "arrange-equal-width",
      name: "Arrange panes horizontally (equal width)",
      callback: () => this.arrange("equal"),
    });

    this.addCommand({
      id: "reset-arrangement",
      name: "Reset pane arrangement",
      callback: () => this.reset(),
    });

    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        if (this.settings.autoArrange && !this.arrangeGuard) {
          this.arrange(this.settings.autoArrangeMode);
        }
      })
    );

    this.addSettingTab(new HorizontalNotesSettingTab(this.app, this));
  }

  onunload() {
    this.reset();
    this.styleEl?.remove();
    document.body.classList.remove("horizontal-notes-active");
  }

  arrange(mode: ArrangeMode) {
    let leaves = this.getRootLeaves();
    if (leaves.length === 0) return;

    this.arrangeGuard = true;
    this.ensureVerticalRoot();

    if (this.settings.maxColumns > 0 && leaves.length > this.settings.maxColumns) {
      leaves = leaves.slice(0, this.settings.maxColumns);
    }

    const gap = this.settings.gapSize;

    if (mode === "fixed") {
      const width = this.clampWidth(this.settings.paneWidth);
      this.applyToLeaves(leaves, (parent, i) => {
        parent.style.flex = `0 0 ${width}px`;
        parent.style.width = `${width}px`;
        parent.style.minWidth = `${this.settings.minPaneWidth}px`;
        parent.style.maxWidth = `${this.settings.maxPaneWidth}px`;
        parent.style.marginRight = i < leaves.length - 1 ? `${gap}px` : "0";
      });
    } else {
      const totalGap = gap * (leaves.length - 1);
      this.applyToLeaves(leaves, (parent, i) => {
        parent.style.flex = "1 1 0";
        parent.style.width = `calc((100% - ${totalGap}px) / ${leaves.length})`;
        parent.style.minWidth = `${this.settings.minPaneWidth}px`;
        parent.style.maxWidth = `${this.settings.maxPaneWidth}px`;
        parent.style.marginRight = i < leaves.length - 1 ? `${gap}px` : "0";
      });
    }

    this.activateStyles();
    this.arrangeGuard = false;

    const label = mode === "fixed" ? `${this.clampWidth(this.settings.paneWidth)}px` : "equal";
    new Notice(`${leaves.length} panes arranged (${label})`);
  }

  reset() {
    this.applyToLeaves(this.getRootLeaves(), (parent) => {
      parent.style.flex = "";
      parent.style.width = "";
      parent.style.minWidth = "";
      parent.style.maxWidth = "";
      parent.style.marginRight = "";
    });
    document.body.classList.remove("horizontal-notes-active");
    this.styleEl.textContent = "";
    new Notice("Pane arrangement reset");
  }

  private applyToLeaves(
    leaves: WorkspaceLeaf[],
    fn: (parent: HTMLElement, index: number) => void
  ) {
    leaves.forEach((leaf, i) => {
      const el = (leaf as any).containerEl as HTMLElement | undefined;
      const parent = el?.parentElement;
      if (parent) fn(parent, i);
    });
  }

  private getRootLeaves(): WorkspaceLeaf[] {
    const leaves: WorkspaceLeaf[] = [];
    this.app.workspace.iterateRootLeaves((leaf: WorkspaceLeaf) => {
      leaves.push(leaf);
    });
    return leaves;
  }

  private ensureVerticalRoot() {
    const root = this.app.workspace.rootSplit as any;
    if (root && root.direction !== "vertical") {
      root.direction = "vertical";
    }
  }

  private clampWidth(w: number): number {
    return Math.max(this.settings.minPaneWidth, Math.min(this.settings.maxPaneWidth, w));
  }

  private activateStyles() {
    this.styleEl.textContent = `
      .horizontal-notes-active .workspace-split.mod-root {
        overflow-x: auto;
        overflow-y: hidden;
      }
      .horizontal-notes-active .workspace-split.mod-root > .workspace-leaf,
      .horizontal-notes-active .workspace-split.mod-root > .workspace-tabs {
        flex-shrink: 0;
      }
    `;
    document.body.classList.add("horizontal-notes-active");
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

class HorizontalNotesSettingTab extends PluginSettingTab {
  plugin: HorizontalNotesPlugin;

  constructor(app: App, plugin: HorizontalNotesPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "Horizontal Notes" });

    new Setting(containerEl)
      .setName("Pane width")
      .setDesc("Target width per pane in pixels (fixed-width mode)")
      .addSlider((s) =>
        s
          .setLimits(200, 2400, 50)
          .setValue(this.plugin.settings.paneWidth)
          .setDynamicTooltip()
          .onChange(async (v) => {
            this.plugin.settings.paneWidth = v;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Min pane width")
      .setDesc("Minimum width a pane can shrink to (pixels)")
      .addSlider((s) =>
        s
          .setLimits(150, 800, 50)
          .setValue(this.plugin.settings.minPaneWidth)
          .setDynamicTooltip()
          .onChange(async (v) => {
            this.plugin.settings.minPaneWidth = v;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Max pane width")
      .setDesc("Maximum width a pane can grow to (pixels)")
      .addSlider((s) =>
        s
          .setLimits(400, 3000, 100)
          .setValue(this.plugin.settings.maxPaneWidth)
          .setDynamicTooltip()
          .onChange(async (v) => {
            this.plugin.settings.maxPaneWidth = v;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Gap between panes")
      .setDesc("Spacing between panes in pixels")
      .addSlider((s) =>
        s
          .setLimits(0, 48, 2)
          .setValue(this.plugin.settings.gapSize)
          .setDynamicTooltip()
          .onChange(async (v) => {
            this.plugin.settings.gapSize = v;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Max columns")
      .setDesc("Maximum number of panes to arrange (0 = unlimited)")
      .addSlider((s) =>
        s
          .setLimits(0, 12, 1)
          .setValue(this.plugin.settings.maxColumns)
          .setDynamicTooltip()
          .onChange(async (v) => {
            this.plugin.settings.maxColumns = v;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Auto-arrange")
      .setDesc("Automatically arrange panes when layout changes")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.autoArrange).onChange(async (v) => {
          this.plugin.settings.autoArrange = v;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Auto-arrange mode")
      .setDesc("Which arrangement mode to use for auto-arrange")
      .addDropdown((d) =>
        d
          .addOption("fixed", "Fixed width")
          .addOption("equal", "Equal width")
          .setValue(this.plugin.settings.autoArrangeMode)
          .onChange(async (v) => {
            this.plugin.settings.autoArrangeMode = v as ArrangeMode;
            await this.plugin.saveSettings();
          })
      );
  }
}
