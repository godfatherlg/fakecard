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
export const WHATS_NEW_VERSION = '1.0.104';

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
        en: 'Editing regular cloze, mind map cloze, and image mask groups now keeps FSRS with the same hidden content when groups are renumbered or surrounding text changes. Merging keeps the card with more history and backs up the other; splits and new groups start fresh.',
        zh: '编辑普通挖空、思维导图挖空和图片蒙版分组时，改组号或修改周围文字会让 FSRS 跟着相同的挖空内容保留；合并分组保留复习历史更多的卡片并备份另一张；拆分或新增分组的新卡从头开始，不复制旧 FSRS。',
    },
    {
        en: 'Saving an edited panel now re-reads the latest stored card, so merging or removing a group never lets an old snapshot resurrect a deleted card; removed cards are backed up before deletion.',
        zh: '编辑面板保存后会重新读取最新卡片，合并或删除分组时不会再让旧快照把已删除的卡片写回来；被删除的卡片在删除前会自动备份。',
    },
    {
        en: 'The image mask panel can now frame one reference character for timing: without a frame it keeps the default whole-picture count × covered area; with a frame, covered content is estimated as masked area ÷ framed character area instead.',
        zh: '图片蒙版面板新增“框选参考字”：不框选时仍按默认整图字数 × 遮盖面积计算；框住一个字后，遮盖内容字数改为按遮盖面积 ÷ 参考字框面积估算。',
    },
    {
        en: 'The reference character frame is shared by all group cards of the same picture and survives reopening, splitting, and adding groups. You can re-frame it or switch back to the default count at any time.',
        zh: '参考字框会随图片卡保存，同一张图的所有分组卡共享，重新打开、拆分或新增分组都会继承；可随时重选参考字或改用默认字数恢复默认计算。',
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
