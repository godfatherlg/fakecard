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
export const WHATS_NEW_VERSION = '1.0.106';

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
        en: 'The read-only card preview opened from a source badge now has a "Locate in Browse" button. It closes the preview, switches to Browse, clears old search text and deck filters, selects and scrolls to the card, and shows its preview with the edit button ready; the card and its schedule are not changed.',
        zh: '阅读模式点击来源图标打开的只读卡片预览新增“在浏览中定位”按钮：点击后关闭预览并切换到浏览页，清空原有搜索词和牌组筛选，选中并滚动到当前卡片，右侧显示预览和编辑按钮，方便继续编辑；不会修改卡片或影响复习计划。',
    },
    {
        en: 'Browse search now accepts a full card ID directly, or as id:<cardId>, and matches it case-insensitively to find exactly that card. Partial IDs do not match, and full-text search for questions, answers, decks and tags keeps working as before.',
        zh: '浏览页搜索框现在可以直接粘贴完整卡片 ID，或使用 id:卡片ID 写法，不区分大小写，精确搜出这一张卡；输入部分 ID 不会误匹配，原有的题目、答案、牌组、标签等全文搜索保持不变。',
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
