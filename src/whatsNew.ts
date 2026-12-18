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
export const WHATS_NEW_VERSION = '1.0.103';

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
        en: 'Revealing a mind map answer no longer flashes an unpositioned frame: the map now centres and restores its view before the browser paints.',
        zh: '思维导图看答案不再闪烁：导图会在浏览器绘制前同步完成居中与视图恢复，不会先闪出一帧未定位的画面。',
    },
    {
        en: 'Whole-node cloze holes now use the same blue [___] mask as regular holes (with hints shown as [hint] and the same green answer highlight), instead of a separate question-mark card and dashed box.',
        zh: '整节点挖空改为与普通挖空一致的蓝色 [___] 遮盖（有提示时显示 [提示]，答案使用同样的绿色高亮），不再显示独立问号节点和虚线外框。',
    },
    {
        en: 'After editing a mind map or cloze card and merging groups, the review view now drops resulting deleted cards and rating, editing, or undoing can no longer write a removed card back from a stale snapshot.',
        zh: '编辑思维导图或挖空卡并合并分组后，复习界面会自动移除被删除的卡片；评分、编辑和撤销评分前都会读取最新卡片，不再把已删除的旧卡写回磁盘。',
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
