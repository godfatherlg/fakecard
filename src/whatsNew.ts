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
export const WHATS_NEW_VERSION = '1.0.101';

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
        en: 'Once a card reaches the child-card failing threshold, its child button now stays red with a score badge (for example 4/4) across refreshes and later showings; the prompt still appears immediately after the rating that crosses the threshold. The prompt and the red button menu now also offer "Reset failing score", which stores a per-card cutoff so counting starts over without deleting review history or changing statistics or scheduling.',
        zh: '失败分达到上限后，建子卡按钮现在会持续红色并显示分数徽标（例如 4/4），刷新或下次再看到这张卡也不会消失；刚越过阈值的那次评分后仍会立即弹出提示。弹窗和红色按钮菜单里新增「重新计数失败分」：只为这张卡保存一个新的计数起点，从 0 重新累计，不删除复习记录，也不改变统计和排程。',
    },
    {
        en: 'The answer-side overtime badge now keeps updating through both scored slow steps: +0.5 at 1.5x the budget and +1 at 2x, instead of freezing at +0.5. The score recorded on rating already followed the real elapsed time and now matches what the badge shows.',
        zh: '答案侧超时徽标现在会完整显示两档慢答加分：1.5 倍预算显示 +0.5，达到 2 倍预算更新为 +1，不再提前停在 +0.5；评分时实际写入的分数原本就按真实超时计算，现在与显示保持一致。',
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
