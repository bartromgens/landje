import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { settle, testProviders } from '../testing';
import { Status } from './status';

describe('Status', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [Status], providers: testProviders });
  });

  it('shows the health of the backend', async () => {
    const fixture = TestBed.createComponent(Status);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/healthz')
      .flush({ status: 'ok', version: 'abc123', db: 'ok' });
    await settle(fixture);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-testid="health"]')?.textContent).toContain('abc123');
  });

  it('says so when the backend is not reachable', async () => {
    const fixture = TestBed.createComponent(Status);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/healthz')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await settle(fixture);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-testid="health"]')).toBeNull();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
  });
});
