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
export const WHATS_NEW_VERSION = '1.0.108';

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
        en: 'Independent cloze cards now split by first-level list items only: nested sublists stay inside their parent card instead of becoming separate cards. Grouped cloze cards follow the same rule, with one first-level list item as one group and all highlights inside it sharing that group.',
        zh: '新建独立填空卡现在只按一级列表项拆卡，嵌套子列表保留在所属一级卡中，不再每个子项拆成一张；分组填空卡同样以一个一级列表项作为一组，一级项及其子项的高亮共用同一组号。',
    },
    {
        en: 'Settings → Daily pace has a new "Daily refresh hour" (default 4 AM, like Anki). New-card and review quotas, today\'s stats, streaks, bury and forecasts roll over at that hour, so studying at 1-3 AM still counts for the previous day. Existing review logs are re-filed by their timestamps automatically, and views refresh at the rollover hour.',
        zh: '设置 → 每日节奏新增「每日刷新时间」（默认凌晨 4 点，与 Anki 一致）。新卡和复习额度、今日统计、连续天数、埋藏和到期预测都按这个时刻切换学习日，凌晨 1-3 点学习仍算前一天；已有复习日志会按时间戳自动重新归入对应学习日，到点自动刷新队列和统计。',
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
