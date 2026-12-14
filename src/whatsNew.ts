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
export const WHATS_NEW_VERSION = '1.0.91';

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
        en: 'Independent cloze drafts now convert ==highlights== into c1/c2 holes immediately, instead of showing the highlight source.',
        zh: '独立填空临时草稿现在会把 ==高亮== 立即转成 c1/c2 挖空，不再显示高亮源码。',
    },
    {
        en: 'The independent cloze preview now renders Markdown like the review screen: masks on the front, answers on the back, plus formatted links, math, and wiki links.',
        zh: '独立填空预览现在按复习界面的样式渲染 Markdown：正面显示遮罩、背面显示答案，加粗、链接、公式和 Wiki 链接都正常渲染。',
    },
    {
        en: 'Closing a temporary Markdown split returns to the previous tab first and delays scratch cleanup, so Obsidian Linter no longer reports ENOENT for the closed draft file.',
        zh: '关闭临时 Markdown 分栏时先切回原标签页，并延迟清理 scratch 文件，避免 Obsidian Linter 对已关闭草稿报 ENOENT。',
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
