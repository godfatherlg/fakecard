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
export const WHATS_NEW_VERSION = '1.0.98';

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
        en: 'After finishing a review, "Add reviews" and "Add new cards" now open a dialog where you type how many cards to add yourself. Empty, decimal or over-limit input is rejected with the allowed range; the button also shows how many cards are left.',
        zh: '复习完成后的「加复习」和「加新卡」按钮改为弹窗，由你自己输入要加几张：空白、小数或超过可用数量的输入会提示允许范围并被拦截；按钮上也会显示当前还剩多少张。',
    },
    {
        en: 'Extra review and new-card allowances now belong to the deck shown on the completion screen: adding cards while reviewing one deck no longer affects any other deck. "All decks" keeps its own shared allowance pool, and the completion screen now shows the current deck.',
        zh: '临时加的复习额度和新卡额度现在绑定到完成页显示的当前牌组：在某个牌组里点「加复习 / 加新卡」不会再串到其他牌组；「全部牌组」作为单独的共享额度池；完成页会显示当前牌组。',
    },
    {
        en: 'The "default amount for add reviews / new cards" setting was removed: the dialog always starts empty and asks for a number. Other daily-pace settings are unchanged.',
        zh: '移除了设置里的「加复习 / 加新卡默认数量」：弹窗每次打开都是空白输入，不再预设默认值；其他每日节奏设置保持不变。',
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
