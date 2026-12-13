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
export const WHATS_NEW_VERSION = '1.0.89';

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
        en: 'New Q&A and grouped cloze cards, including the New card entries, now open in a temporary Markdown editor with live preview. Close the split to save; the toolbar also carries the deck picker and tags field.',
        zh: '新建 Q&A、分组填空以及“新建卡片”里的对应入口，现在都会打开带实时预览的临时 Markdown 编辑器；关闭分栏时保存，工具栏里还能选牌组和填标签。',
    },
    {
        en: 'With plain text selected, Alt+1..9 wraps it into that cloze group. Existing holes and image masks still move between groups with the same keys, with a confirmation before a new or emptied group changes its review cards.',
        zh: '选中普通文字后按 Alt+1..9 会直接包成对应挖空组；已有挖空和图片遮罩仍用同一组快捷键改组，新组或空组影响复习卡时会先确认。',
    },
    {
        en: 'A card that just crossed the failing threshold after a rating now offers a child card immediately, instead of waiting for its next appearance. Child drafts inherit the parent tags and use the selected deck and tags.',
        zh: '评分后刚跨过失败阈值的卡片会立即询问是否创建子卡，不用等下次出现；子卡草稿会继承父卡标签，并使用工具栏选定的牌组和标签。',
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
