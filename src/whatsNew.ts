import { App, Modal, Setting } from 'obsidian';
import { isChinese, t } from './i18n';

/**
 * What changed in the release the user just updated to.
 *
 * The notes live IN the plugin rather than being fetched from GitHub: no
 * network request is needed and it works offline. Only the CURRENT release is
 * listed - the dialog is shown once, right after an update, so notes for older
 * versions would never be read.
 *
 * Update WHATS_NEW_VERSION and WHATS_NEW together when cutting a release; the
 * text mirrors RELEASE_NOTES.md.
 */
export const WHATS_NEW_VERSION = '1.0.121';

/**
 * English and Chinese side by side in one entry, so a translation cannot be
 * forgotten when a line is added.
 */
interface WhatsNewEntry {
    en: string;
    zh: string;
}

const WHATS_NEW: WhatsNewEntry[] = [
    {
        en: 'Mind-map branch layout is reworked: nodes with more than 5 direct children get a centred frame of 3 items per column, with no wires inside it. Each item with children and its right-hand sub-block share a very pale translucent tone (six distinct soft hues, no bolding), and links leave the frame border in the source item\'s colour while the root line stays dark.',
        zh: '导图分支布局重做：直接子节点超过 5 条时生成纵向居中、每列 3 个的背景框，框内零连线；框里有下级的条目与右侧对应子块用同一种很淡的半透明色配对（6 种区分明显的柔和色，不加粗），连线从框边出发并取来源条目颜色，第一根线保持黑色。',
    },
    {
        en: 'Node borders and connectors are clearer: links are 2px --text-muted and node boxes 1px --text-muted, one step lighter than the frame border.',
        zh: '节点边框与连线更清晰：连线 2px --text-muted，节点框 1px --text-muted，比背景框细一档。',
    },
];

export class WhatsNewModal extends Modal {
    constructor(app: App, private readonly version: string) {
        super(app);
    }

    onOpen(): void {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('fakecard-whats-new');
        contentEl.createEl('h2', { text: `${t('whatsNew.title')} · ${this.version}` });

        const chinese = isChinese();
        const list = contentEl.createEl('ul');
        list.addClass('fakecard-whats-new-list');
        for (const entry of WHATS_NEW) {
            list.createEl('li', { text: chinese ? entry.zh : entry.en });
        }

        new Setting(contentEl)
            .addButton((button) => button
                .setButtonText(t('whatsNew.notes'))
                .onClick(() => {
                    window.open(
                        `https://github.com/godfatherlg/fakecard/releases/tag/${this.version}`,
                        '_blank',
                    );
                }))
            .addButton((button) => button
                .setButtonText(t('whatsNew.close'))
                .setCta()
                .onClick(() => this.close()));
    }

    onClose(): void {
        this.contentEl.empty();
    }
}
