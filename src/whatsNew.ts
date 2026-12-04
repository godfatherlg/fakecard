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
export const WHATS_NEW_VERSION = '1.0.59';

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
        en: 'Q&A, cloze and mind-map questions now have a copy button; image cards do not. Copy the prompt only, or switch to question + reference answer in Grading template.',
        zh: '问答、挖空和导图卡的问题面新增复制按钮，图片卡没有；可在「批改模板」里切换为「仅题目」或「题目 + 参考答案」。',
    },
    {
        en: 'A mind map copies its indented outline text, never a picture. The full mode adds the answer, card type, deck and an answer slot.',
        zh: '导图卡复制带层级的文本大纲，不是图片；完整模式会附带答案、卡片类型、牌组和作答占位。',
    },
    {
        en: 'The grading skill template is now a skill spec: your AI platform generates a runnable skill, with a 2-minute target, a 3-minute cap and a one-pass OCR fallback.',
        zh: '批改 skill 模板改为生成规格：AI 平台据此生成可运行的 skill，并内置 2 分钟目标、3 分钟硬上限和一次性 OCR 降级策略。',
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
