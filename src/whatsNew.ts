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
export const WHATS_NEW_VERSION = '1.0.94';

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
        en: 'New cards no longer trigger a child-card prompt on their first day: the first review is ignored, and when 1m/10m learning steps repeat the card on day one, that day counts at most one follow-up review. With learning steps off, the single first review counts normally.',
        zh: '新卡首日不再触发子卡提示：第一次复习不计入；开启 1 分钟、10 分钟学习步骤时，首日多次复习最多只计一条后续记录；关闭学习步骤时，首日唯一一次首评正常计入。',
    },
    {
        en: 'Slow-answer Hard points are now capped at 2 slow steps per review (default +1 Hard). A long pause on the answer side no longer adds an unbounded amount to the failing score.',
        zh: '单次慢答累计的 Hard 分现在最多计 2 个慢答步（默认最多 +1 Hard）；在答案面停留很久也不会再加出大量失败分。',
    },
    {
        en: 'When an automatic child-card prompt appears, review stays on the current card. Cancel advances to the next card; building a child runs the child flow and pauses the parent once created.',
        zh: '自动弹出建子卡提示时会停留在当前卡片：点取消才跳到下一张卡；点建子卡则进入子卡流程，创建成功后暂停父卡并刷新队列。',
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
