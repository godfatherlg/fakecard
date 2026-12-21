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
export const WHATS_NEW_VERSION = '1.0.111';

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
        en: 'The move-to-end button now supports counted short taps and a long press: repeated taps keep the current card on screen with a “Move back N” hint, and after a 0.75 s pause commit the card behind the Nth following card without saving, rating or logging; holding for 0.55 s sends it straight to the end of today\'s queue.',
        zh: '“移到今天最后”按钮现在支持累计短按和长按：连续短按会留在当前卡并显示“延后 N 张”，停顿约 0.75 秒后把卡移到后面第 N 张之后，不保存、不评价、不记录；按住约 0.55 秒直接移到今天队列最后。',
    },
    {
        en: 'Add new cards fixes: confirming with Enter no longer reveals the rebuilt first card on its answer side; remaining unseen cards are decremented after rating (and restored on undo); and newly added cards are placed before due learning-step cards so 1m/10m learning cards do not interrupt the new batch.',
        zh: '修复加新卡相关问题：按 Enter 确认弹窗后松键不会再误翻新队列第一张卡的答案面；评价新卡后同步更新牌组剩余新卡数（撤销时恢复）；开启 1 分钟/10 分钟学习步骤时，加新卡后新卡排在到期学习卡前面，不再被打断。',
    },
    {
        en: 'Highlight-to-cloze now allows single equals inside ==...== (such as URL parameters like #page=4) and splits a multi-line Word highlight into one cloze hole per line while keeping indentation and list/quote/heading prefixes intact, across selection conversion, list/grouped generation, panel editing, group sync and mind-map inline rendering.',
        zh: '高亮转挖空现在支持内容里带单个等号（如 #page=4 链接参数）的 ==...==，并能把 Word 整段多行高亮按行拆成逐行挖空，保留缩进和列表/引用/标题前缀；覆盖选区转换、列表/分组制卡、面板编辑、分组同步和导图行内高亮。',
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
