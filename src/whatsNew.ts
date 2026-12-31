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
export const WHATS_NEW_VERSION = '1.0.119';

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
        en: 'Mind-map cards with study notes now keep the map at its full question-side size on the answer side, with notes (and zoomed pictures) below the fold and scrollable; links inside map nodes are now clickable.',
        zh: '带鉴别点/路径点的导图卡翻到答案面后，导图保持与问题面一致的大小，鉴别点排在下方按需滚动查看（放大图片也能滚到底）；导图节点里的链接现在可以点击打开了。',
    },
    {
        en: 'Similar-card matching now includes answers, recall paths and differentiation notes. The red threshold is configurable (default 90%), and Q&A question weighting is an optional toggle (off by default; when on, set only the question weight, default 75 / 25).',
        zh: '相似卡片比对纳入答案、路径点与鉴别点；变红阈值可在设置页调整（默认 90%）；新增「问答卡按权重匹配」开关（默认关闭，打开后只需设题目权重，默认 75 / 25）。',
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
