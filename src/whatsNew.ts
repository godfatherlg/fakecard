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
export const WHATS_NEW_VERSION = '1.0.97';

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
        en: 'The 📇 badge next to note blocks now supports every card type - Q&A, cloze, mind map and image cards. Multiple cards from the same block are grouped as 📇 N, and badges keep following the block after the note is edited or moved. In reading mode they appear reliably even in long, virtualized notes.',
        zh: '笔记段落旁的 📇 角标现在支持问答、挖空、思维导图和图片等所有卡片类型；同一段落的多张卡片合并显示为 📇 N，原文改动或移动后角标仍会跟着段落走；长笔记在阅读模式下滚动后也能稳定显示。',
    },
    {
        en: 'Clicking a badge opens a read-only card preview instead of the Browse view. You can reveal the answer and step through all cards on the block with previous / next, without rating or changing any schedule. Mind map previews also show which group is on screen.',
        zh: '点击角标不再进入浏览视图，而是打开只读的「卡片预览」：可以显示答案，并用上一张 / 下一张切换同一段落的所有卡片，不会评分或改动复习进度；思维导图预览会显示当前分组编号。',
    },
    {
        en: 'Mind map badges are anchored to the map\'s root / title line (usually its section heading), so they no longer land on an inner list item or another question. Source jumping now locates slightly edited or moved blocks more accurately, scrolls straight to the right line, and shows a clear notice when the card, note or source block is missing instead of jumping somewhere else.',
        zh: '思维导图角标固定落在导图根标题行（通常是章节标题），不会再误标到内层列表或其他题目上；「在原文打开」在原文移动或轻微修改后仍能近似定位并滚动到对应行，卡片、笔记或来源段落被删掉时会明确提示，不再误跳到别处。',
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
