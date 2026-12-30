export default function Overlays() {
  return (
    <>
      <div className="modal-backdrop" id="modalBackdrop">
        <div className="modal" id="modalCard" />
      </div>
      <div className="saving-pill" id="savingPill">
        <span className="dot-pulse" /> Saving&hellip;
      </div>
    </>
  );
}
