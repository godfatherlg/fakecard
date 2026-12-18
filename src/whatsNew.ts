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
export const WHATS_NEW_VERSION = '1.0.105';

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
        en: 'Revealed image occlusion masks now stay as translucent overlays: the asked group uses a lighter version of the cloze-answer green, other groups become a translucent grey shadow, and the picture stays readable. Masks remain opaque before reveal, and the "mask all groups" setting still controls other groups.',
        zh: '图片蒙版揭开后不再直接消失，而是显示透明底色：当前组使用比填空答案更淡的绿色，其他组使用透明灰色阴影，图片内容清晰可读；揭开前仍保持不透明遮挡，“遮盖全部组”设置继续控制其他组是否显示。',
    },
    {
        en: 'The review toolbar now has a "Move this card to the end of today\'s queue" button (also a command). It only changes the current session\'s display order: no rating or review log is written, FSRS and the original order stay untouched, and rebuilding the queue restores the normal today order.',
        zh: '复习界面顶部工具栏新增“把这张卡移到今天最后”按钮（命令面板也可执行）：只调整当前复习会话的显示顺序，不评分、不写复习记录，也不改变 FSRS 与原有排序；重新加载队列后会恢复正常的今日排序。',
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
