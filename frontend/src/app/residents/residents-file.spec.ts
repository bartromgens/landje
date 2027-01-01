import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { testProviders } from '../testing';
import { ResidentsFile } from './residents-file';

describe('ResidentsFile', () => {
  it('reads bewoners.md once, and keeps it', () => {
    TestBed.configureTestingModule({ providers: testProviders });
    const file = TestBed.inject(ResidentsFile);
    expect(file.text()).toBeNull();

    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/content/bewoners.md').flush('# T\n\n## Vlinders');
    expect(TestBed.inject(ResidentsFile).text()?.groups[0].id).toBe('vlinders');
    http.verify();
  });
});
